import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** 설치 없이 쓰는 웹 버전. 서버 기능 없이 정적 파일만으로 동작한다. */
export default defineConfig({
  root: 'site',
  // 어느 주소 아래에 올려도 열리게 한다.
  base: './',
  publicDir: false,
  plugins: [react()],
  // WebAssembly 파일의 위치를 스스로 찾는 패키지라 미리 묶으면 열리지 않는다.
  optimizeDeps: { exclude: ['@jsquash/webp'] },
  server: {
    host: '127.0.0.1',
    port: Number(process.env.PORT ?? 5189),
    strictPort: true,
    fs: { allow: [import.meta.dirname] },
  },
  build: { outDir: '../.vite/site', emptyOutDir: true },
});
