import type { WebpCodec } from '../src/maker/pack.ts';

/** 내려받을 때만 쓰므로 처음 화면을 열 때는 받지 않는다. */
export async function loadCodec(): Promise<WebpCodec> {
  const [{ default: encode }, { default: decode }] = await Promise.all([
    import('@jsquash/webp/encode.js'),
    import('@jsquash/webp/decode.js'),
  ]);
  return {
    async encode({ width, height, data }) {
      const pixels = new ImageData(new Uint8ClampedArray(data), width, height);
      return new Uint8Array(await encode(pixels, { lossless: 1, exact: 1 }));
    },
    async decode(bytes) {
      const { width, height, data } = await decode(Uint8Array.from(bytes).buffer);
      const pixels = Uint8Array.from(data);
      return { width, height, data: pixels, format: 'webp', hasAlpha: pixels.some((value, i) => i % 4 === 3 && value < 255) };
    },
  };
}
