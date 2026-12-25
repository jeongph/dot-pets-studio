import sharp from 'sharp';
import type { RgbaImage } from './raster.ts';
import type { DecodedImage } from './webp-info.ts';

export async function encodeLosslessWebp(image: RgbaImage): Promise<Buffer> {
  return sharp(image.data, { raw: { width: image.width, height: image.height, channels: 4 } })
    .webp({ lossless: true, effort: 6 })
    .toBuffer();
}

export async function decodeImage(bytes: Uint8Array): Promise<DecodedImage> {
  const input = sharp(bytes);
  const meta = await input.metadata();
  const { data, info } = await input
    .toColourspace('srgb')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.channels !== 4) throw new Error(`RGBA로 읽을 수 없는 이미지입니다(채널 ${info.channels}개).`);
  return {
    width: info.width,
    height: info.height,
    // 공유 버퍼 풀의 오프셋 때문에 32비트 단위로 읽지 못하는 일이 없도록 새 버퍼에 옮긴다.
    data: Uint8Array.from(data),
    format: meta.format ?? 'unknown',
    hasAlpha: meta.hasAlpha ?? false,
  };
}
