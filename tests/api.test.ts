import assert from 'node:assert/strict';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import type { ViteDevServer } from 'vite';
import { studioApi } from '../src/studio/api.ts';
import { buildCharacter } from '../src/studio/build.ts';
import { Workspace } from '../src/studio/character.ts';
import { encodeLosslessWebp } from '../src/studio/webp.ts';
import { projectRoot, temporaryDir, validSheet, writeAtlasCharacter } from './helpers.ts';

type Middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => void;

/** Vite를 띄우지 않고 플러그인이 다는 처리기만 HTTP 서버에 붙인다. */
async function serve(t: TestContext) {
  const root = await temporaryDir(t);
  const previous = process.env.DOT_PETS_ROOT;
  process.env.DOT_PETS_ROOT = root;
  t.after(() => {
    if (previous === undefined) delete process.env.DOT_PETS_ROOT;
    else process.env.DOT_PETS_ROOT = previous;
  });
  let handler: Middleware | undefined;
  const fake = {
    config: { root: projectRoot, logger: { error: () => undefined } },
    middlewares: { use: (value: Middleware) => (handler = value) },
    watcher: { add: () => undefined, on: () => undefined },
    ws: { send: () => undefined },
  } as unknown as ViteDevServer;
  (studioApi().configureServer as (server: ViteDevServer) => void)(fake);
  const server = createServer((req, res) => handler!(req, res, () => res.writeHead(404).end()));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const sheet = await encodeLosslessWebp(validSheet());
  await writeAtlasCharacter(root, 'served', sheet);
  const workspace = new Workspace(root);
  await buildCharacter(workspace, await workspace.load('served'));
  return { base, sheet };
}

test('화면은 저장된 WebP와 검사 결과를 받고, 화면에서 만든 ZIP을 다시 읽는다', async (t) => {
  const { base, sheet } = await serve(t);
  const get = (file: string) => fetch(`${base}/api/characters${file}`);
  assert.ok(Buffer.from(await (await get('/served/sheet')).arrayBuffer()).equals(sheet));
  assert.equal(((await (await get('/served/report')).json()) as { ok: boolean }).ok, true);
  assert.equal((await get('/served/sheet?from=zip')).status, 422, 'ZIP을 만들기 전');
  const packed = await fetch(`${base}/api/characters/served/pack`, { method: 'POST', headers: { origin: base } });
  assert.equal(packed.status, 200);
  assert.ok(Buffer.from(await (await get('/served/sheet?from=zip')).arrayBuffer()).equals(sheet));
  assert.match((await get('/served/zip')).headers.get('content-disposition') ?? '', /served-v3\.zip/);
});

test('다른 사이트가 보낸 작업 요청과 폴더 밖 주소를 거절한다', async (t) => {
  const { base } = await serve(t);
  const post = (headers: Record<string, string>) => fetch(`${base}/api/characters/served/build`, { method: 'POST', headers });
  assert.equal((await post({ origin: 'https://example.com' })).status, 403);
  assert.equal((await post({ origin: 'null' })).status, 403);
  assert.equal((await post({ 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await fetch(`${base}/api/characters/${encodeURIComponent('../served')}/report`)).status, 422);
  assert.equal((await fetch(`${base}/api/${path.basename('nothing')}`)).status, 404);
});
