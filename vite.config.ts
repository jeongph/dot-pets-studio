import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { studioApi } from './src/studio/api.ts';

export default defineConfig({
  plugins: [react(), studioApi()],
  server: {
    // 이 컴퓨터에서만 연다.
    host: '127.0.0.1',
    port: Number(process.env.PORT ?? 5188),
    strictPort: true,
  },
  // dist/는 펫 ZIP을 담는 폴더라 웹 번들과 섞지 않는다.
  build: { outDir: '.vite/web' },
});
