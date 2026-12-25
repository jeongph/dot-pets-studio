import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Plugin } from 'vite';
import { Workspace } from './character.ts';
import { StudioError, messageOf } from './errors.ts';
import { runOfficialChecks } from './official.ts';
import { SPRITESHEET_FILE } from './manifest.ts';
import type { SheetOrigin } from './report.ts';
import { inspectPet, packCharacter, readPet, summarizeAll } from './studio.ts';

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

/** 다른 사이트가 열어 둔 개발 서버에 작업을 시키지 못하게 같은 출처만 받는다. */
function isSameOrigin(req: IncomingMessage): boolean {
  const { origin, host } = req.headers;
  if (!origin) return req.headers['sec-fetch-site'] === undefined || req.headers['sec-fetch-site'] === 'same-origin';
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** 그리기 코드는 한 번 읽으면 프로세스에 남으므로, 고친 내용이 바로 반영되게 매번 새 프로세스에서 빌드한다. */
function buildInChild(projectRoot: string, id: string): Promise<void> {
  const cli = path.join(projectRoot, 'src', 'studio', 'cli.ts');
  return new Promise((resolve, reject) => {
    execFile(
      process.execPath,
      [cli, 'build', id],
      { cwd: projectRoot, timeout: 120_000, env: process.env },
      (error, _stdout, stderr) => {
        if (error) reject(new StudioError(stderr.trim() || error.message));
        else resolve();
      },
    );
  });
}

/** 미리보기 화면이 쓰는 로컬 API. 개발 서버 안에서만 동작한다. */
export function studioApi(): Plugin {
  return {
    name: 'dot-pets-studio-api',
    configureServer(server) {
      const projectRoot = server.config.root;
      const workspace = new Workspace(process.env.DOT_PETS_ROOT ?? projectRoot);

      // 빌드와 ZIP 만들기가 겹쳐 반쯤 쓴 파일을 읽지 않도록 한 번에 하나씩 처리한다.
      let queue: Promise<unknown> = Promise.resolve();
      const inOrder = <T>(job: () => Promise<T>): Promise<T> => {
        const result = queue.then(job, job);
        queue = result.catch(() => undefined);
        return result;
      };

      const handle = async (req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> => {
        const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
        if (parts[1] !== 'characters') return sendJson(res, 404, { message: '없는 주소입니다.' });
        const [, , id, what] = parts;
        if (!id) return sendJson(res, 200, await summarizeAll(workspace));
        const origin: SheetOrigin = url.searchParams.get('from') === 'zip' ? 'zip' : 'build';

        if (req.method === 'GET' && what === 'sheet') {
          const sheet = (await readPet(workspace, id, origin)).entries.get(SPRITESHEET_FILE);
          if (!sheet) throw new StudioError('시트 파일이 없습니다. 다시 빌드해 주세요.');
          res.setHeader('Content-Type', 'image/webp');
          res.setHeader('Cache-Control', 'no-store');
          res.end(sheet);
          return;
        }
        if (req.method === 'GET' && what === 'report') return sendJson(res, 200, await inspectPet(workspace, id, origin));
        if (req.method === 'GET' && what === 'zip') {
          const { config } = await workspace.load(id);
          const bytes = await readFile(workspace.zipPath(id, config.specVersion));
          res.setHeader('Content-Type', 'application/zip');
          res.setHeader('Content-Disposition', `attachment; filename="${id}-v${config.specVersion}.zip"`);
          res.setHeader('Cache-Control', 'no-store');
          res.end(bytes);
          return;
        }
        if (req.method === 'POST') {
          if (!isSameOrigin(req)) return sendJson(res, 403, { message: '이 화면에서만 실행할 수 있습니다.' });
          if (what === 'build') {
            await workspace.load(id);
            await inOrder(() => buildInChild(projectRoot, id));
            return sendJson(res, 200, { ok: true });
          }
          if (what === 'pack') {
            const result = await inOrder(() => packCharacter(workspace, id));
            return sendJson(res, 200, { path: result.path, bytes: result.bytes });
          }
          if (what === 'official') return sendJson(res, 200, await runOfficialChecks(await readPet(workspace, id, origin)));
        }
        sendJson(res, 404, { message: '없는 주소입니다.' });
      };

      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        if (!url.pathname.startsWith('/api/')) return next();
        handle(req, res, url).catch((error: unknown) => {
          if (!(error instanceof StudioError)) server.config.logger.error(messageOf(error));
          if (res.headersSent) res.end();
          else sendJson(res, error instanceof StudioError ? 422 : 500, { message: messageOf(error) });
        });
      });

      // 캐릭터 파일이나 결과물이 바뀌면 열어 둔 화면에 알린다.
      const watched = [workspace.charactersDir, path.join(workspace.root, 'dist')];
      server.watcher.add(watched);
      let timer: NodeJS.Timeout | undefined;
      server.watcher.on('all', (_event, file) => {
        if (file.endsWith('.tmp') || !watched.some((dir) => path.resolve(file).startsWith(dir + path.sep))) return;
        clearTimeout(timer);
        timer = setTimeout(() => server.ws.send({ type: 'custom', event: 'pets:changed' }), 150);
      });
    },
  };
}
