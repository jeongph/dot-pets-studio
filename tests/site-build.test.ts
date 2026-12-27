import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { build, preview, type PreviewServer } from 'vite';
import { unpackPetZip } from '../src/studio/pet-zip.ts';
import { launchChrome, projectRoot } from './helpers.ts';

/** 내보낼 때와 똑같이 빌드한 파일을 확인한다. */
const configFile = path.join(projectRoot, 'vite.site.config.ts');
let outDir = '';

before(async () => {
  outDir = await mkdtemp(path.join(tmpdir(), 'dot-pets-site-'));
  await build({ configFile, logLevel: 'error', build: { outDir, emptyOutDir: true } });
});

after(() => rm(outDir, { recursive: true, force: true }));

test('묶어 넣은 패키지와 글꼴의 라이선스 전문을 모두 싣는다', async () => {
  const text = await readFile(path.join(outDir, 'licenses.txt'), 'utf8');
  const sections = new Map(
    text
      .split(/^#{1,2} /m)
      .slice(1)
      .map((section) => [section.split('\n', 1)[0]!, section.slice(section.indexOf('\n')).trim()]),
  );
  const names = ['Dot Pets Studio', 'react - ', 'react-dom - ', 'scheduler - ', 'fflate - ', '@jsquash/webp - ', 'wasm-feature-detect - '];
  for (const name of [...names, 'libwebp', 'Emscripten', 'musl', 'Vite', 'Rolldown', 'esbuild', 'Galmuri11']) {
    assert.ok(
      [...sections.keys()].some((title) => title.startsWith(name)),
      name,
    );
  }
  for (const [title, body] of sections) if (title !== 'Licenses') assert.match(body, /copyright/i, `${title}에 전문이 있다`);
});

test('라이선스를 싣지 않은 옛 브라우저용 보조 코드가 들어 있지 않다', async () => {
  const assets = path.join(outDir, 'assets');
  const scripts = (await readdir(assets)).filter((name) => name.endsWith('.js'));
  assert.ok(scripts.length > 0);
  for (const name of scripts) assert.doesNotMatch(await readFile(path.join(assets, name), 'utf8'), /new MutationObserver/, name);
});

test('하위 주소에 올려도 펫을 내려받고 라이선스를 열 수 있다', async (t) => {
  const browser = await launchChrome();
  if (!browser) {
    t.skip('Google Chrome이 없습니다.');
    return;
  }
  let server: PreviewServer | undefined;
  try {
    server = await preview({ configFile, base: '/some/where/', logLevel: 'error', build: { outDir }, preview: { host: '127.0.0.1', port: 0, strictPort: false } });
    const page = await browser.newPage();
    const failed: string[] = [];
    page.on('response', (response) => response.status() >= 400 && failed.push(response.url()));
    page.on('pageerror', (error) => failed.push(error.message));
    await page.goto(server.resolvedUrls!.local[0]!);

    await page.getByRole('button', { name: '이 페이지에 대해' }).click();
    const [licenses] = await Promise.all([page.waitForEvent('popup'), page.getByRole('link', { name: '사용한 오픈 소스의 라이선스' }).click()]);
    await licenses.waitForLoadState();
    assert.match(await licenses.locator('body').innerText(), /Dot Pets Studio/);
    await licenses.close();
    await page.getByRole('button', { name: '닫기' }).click();

    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '내 펫 내려받기' }).click()]);
    assert.match(download.suggestedFilename(), /^cat-\w+\.zip$/);
    // 끝까지 받은 뒤에 닫지 않으면 브라우저가 닫힐 때 오래 기다린다.
    const { entries } = unpackPetZip(await readFile(await download.path()));
    assert.deepEqual([...entries.keys()].sort(), ['pet.json', 'spritesheet.webp']);
    assert.deepEqual(failed, []);
  } finally {
    await browser.close();
    await server?.close();
  }
});
