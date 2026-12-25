/** 압축하지 않은 RGBA 이미지. 알파는 색에 미리 곱하지 않은 값이다. */
export interface RgbaImage {
  width: number;
  height: number;
  data: Uint8Array;
}

/** 이 값보다 진한 알파만 눈에 보이는 그림으로 본다. 공식 연속성 검사와 같은 기준이다. */
export const VISIBLE_ALPHA = 16;

export function createImage(width: number, height: number): RgbaImage {
  return { width, height, data: new Uint8Array(width * height * 4) };
}

export function crop(image: RgbaImage, x: number, y: number, width: number, height: number): RgbaImage {
  const out = createImage(width, height);
  for (let row = 0; row < height; row += 1) {
    const from = ((y + row) * image.width + x) * 4;
    out.data.set(image.data.subarray(from, from + width * 4), row * width * 4);
  }
  return out;
}

export function paste(target: RgbaImage, source: RgbaImage, x: number, y: number): void {
  for (let row = 0; row < source.height; row += 1) {
    const from = row * source.width * 4;
    target.data.set(source.data.subarray(from, from + source.width * 4), ((y + row) * target.width + x) * 4);
  }
}

/** 도트를 뭉개지 않고 정수배로 키운다. */
export function scaleUp(image: RgbaImage, scale: number): RgbaImage {
  if (scale === 1) return image;
  const out = createImage(image.width * scale, image.height * scale);
  const from = new Uint32Array(image.data.buffer, image.data.byteOffset, image.width * image.height);
  const to = new Uint32Array(out.data.buffer);
  for (let y = 0; y < out.height; y += 1) {
    const sourceRow = Math.floor(y / scale) * image.width;
    for (let x = 0; x < out.width; x += 1) {
      to[y * out.width + x] = from[sourceRow + Math.floor(x / scale)]!;
    }
  }
  return out;
}

/** 완전히 투명한 픽셀에 남은 색을 지운다. 공식 검사는 이 찌꺼기를 오류로 본다. */
export function clearHiddenColor(image: RgbaImage): void {
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) {
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
    }
  }
}
