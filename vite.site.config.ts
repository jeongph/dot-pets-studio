import { readFile } from 'node:fs/promises';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const LICENSES = 'licenses.txt';

/** Vite가 모은 npm 패키지의 라이선스에, 패키지 정보만으로는 드러나지 않는 것을 더한다. */
const EXTRA_LICENSES: ReadonlyArray<{ title: string; file: string; pick?: RegExp }> = [
  { title: 'libwebp, included in @jsquash/webp (BSD-3-Clause)', file: 'node_modules/@jsquash/webp/codec/LICENSE.codec.md' },
  { title: 'Emscripten, included in @jsquash/webp (MIT)', file: 'site/licenses/emscripten.txt' },
  { title: 'musl libc, included in @jsquash/webp (MIT)', file: 'site/licenses/musl.txt' },
  // 뒤쪽은 Vite 자신이 묶은 패키지라 이 페이지에는 들어가지 않는다.
  { title: 'Vite, module loading helpers (MIT)', file: 'node_modules/vite/LICENSE.md', pick: /^MIT License$[\s\S]+?(?=^# )/m },
  { title: 'Rolldown, module loading helpers (MIT)', file: 'node_modules/rolldown/LICENSE' },
  { title: 'esbuild, module loading helpers (MIT)', file: 'node_modules/rolldown/THIRD-PARTY-LICENSE', pick: /^MIT License\n\nCopyright \(c\) 2020 Evan Wallace$[\s\S]+?(?=^---$)/m },
  { title: 'Galmuri11 font (OFL-1.1)', file: 'src/web/assets/galmuri/LICENSE.txt' },
];

function licenses(): Plugin {
  const read = async (file: string, pick = /[\s\S]+/) => {
    const text = pick.exec(await readFile(path.join(import.meta.dirname, file), 'utf8'))?.[0].trim();
    if (!text) throw new Error(`${file}에서 라이선스를 찾지 못했습니다.`);
    return text;
  };
  return {
    name: 'dot-pets:licenses',
    apply: 'build',
    generateBundle: {
      order: 'post',
      async handler(_, bundle) {
        const collected = bundle[LICENSES];
        if (collected?.type !== 'asset') throw new Error('Vite가 라이선스 목록을 만들지 않았습니다.');
        const extra = await Promise.all(EXTRA_LICENSES.map(async ({ title, file, pick }) => `## ${title}\n\n${await read(file, pick)}`));
        collected.source = [`# Dot Pets Studio\n\n${await read('LICENSE')}`, String(collected.source).trim(), ...extra].join('\n\n') + '\n';
      },
    },
  };
}

/** 설치 없이 쓰는 웹 버전. 서버 기능 없이 정적 파일만으로 동작한다. */
export default defineConfig({
  root: 'site',
  // 어느 주소 아래에 올려도 열리게 한다.
  base: './',
  publicDir: false,
  plugins: [react(), licenses()],
  // WebAssembly 파일의 위치를 스스로 찾는 패키지라 미리 묶으면 열리지 않는다.
  optimizeDeps: { exclude: ['@jsquash/webp'] },
  server: {
    host: '127.0.0.1',
    port: Number(process.env.PORT ?? 5189),
    strictPort: true,
    fs: { allow: [import.meta.dirname] },
  },
  build: {
    outDir: '../.vite/site',
    emptyOutDir: true,
    license: { fileName: LICENSES },
    // 옛 브라우저용 보조 코드. 없어도 페이지는 열리고, 넣으면 es-module-shims의 라이선스도 실어야 한다.
    modulePreload: { polyfill: false },
  },
});
