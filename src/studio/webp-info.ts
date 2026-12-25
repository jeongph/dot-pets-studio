import type { RgbaImage } from './raster.ts';

export interface WebpInfo {
  lossless: boolean;
  animated: boolean;
}

/** 압축을 푼 시트. 형식과 알파 채널 여부는 원본 파일의 것이다. */
export interface DecodedImage extends RgbaImage {
  format: string;
  hasAlpha: boolean;
}

/** WebP 컨테이너의 청크를 읽는다. WebP가 아니면 null을 돌려준다. */
export function readWebpInfo(bytes: Uint8Array): WebpInfo | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset: number) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  if (bytes.length < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WEBP') return null;
  const info: WebpInfo = { lossless: false, animated: false };
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const type = tag(offset);
    const length = view.getUint32(offset + 4, true);
    if (type === 'VP8L') info.lossless = true;
    if (type === 'ANIM' || type === 'ANMF') info.animated = true;
    offset += 8 + length + (length % 2);
  }
  return info;
}
