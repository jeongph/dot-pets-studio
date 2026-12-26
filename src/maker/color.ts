/** #rrggbb 색을 다루는 순수 함수 */

type Rgb = readonly [number, number, number];

/** 눈동자, 짙은 코처럼 가장 어두운 곳의 색 */
export const INK = '#2a1c33';
/** 이보다 어두운 털은 눈과 윤곽선이 묻히므로 밝힌다. */
const DARKEST_FUR = 0.2;

export function parseHex(value: string): string | null {
  const text = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(text)) return text;
  if (/^#[0-9a-f]{3}$/.test(text)) return `#${[...text.slice(1)].map((digit) => digit + digit).join('')}`;
  return null;
}

export function toRgb(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}

const toHex = (rgb: Rgb) => `#${rgb.map((part) => Math.round(Math.max(0, Math.min(255, part))).toString(16).padStart(2, '0')).join('')}`;

export function blend(from: string, to: string, amount: number): string {
  const a = toRgb(from);
  const b = toRgb(to);
  return toHex([a[0] + (b[0] - a[0]) * amount, a[1] + (b[1] - a[1]) * amount, a[2] + (b[2] - a[2]) * amount]);
}

/** 눈에 보이는 밝기. 0은 검정, 1은 흰색이다. */
export function brightness(hex: string): number {
  const [r, g, b] = toRgb(hex);
  return (0.3 * r + 0.59 * g + 0.11 * b) / 255;
}

/** 눈에 보이는 색의 차이(OKLab). 회색과 갈색처럼 빛깔이 다르면 밝기가 비슷해도 크게 벌어지게 색의 축을 늘린다. */
export function colorGap(a: string, b: string): number {
  const [from, to] = [toLab(a), toLab(b)];
  return Math.hypot(from[0] - to[0], (from[1] - to[1]) * 2.5, (from[2] - to[2]) * 2.5);
}

function toLab(hex: string): Rgb {
  const [r, g, b] = toRgb(hex).map((part) => {
    const value = part / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as unknown as Rgb;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** 그림에 쓸 수 있을 만큼 밝힌 털색 */
export function furTone(hex: string): string {
  const dark = brightness(hex);
  return dark >= DARKEST_FUR ? hex : blend(hex, '#8a86a8', (DARKEST_FUR - dark) / (0.54 - dark));
}

/** 털의 그늘. 부위 사이의 경계와 아래쪽 가장자리에 쓴다. */
export function shade(hex: string): string {
  return brightness(hex) > 0.8 ? blend(hex, '#a9a3c4', 0.32) : blend(hex, '#4a2440', 0.26);
}

/** 바깥 윤곽선. 새까만 선 대신 털색을 어둡게 해서 쓴다. */
export function outlineOf(fur: string): string {
  const light = brightness(fur);
  return blend(fur, '#2a1830', light > 0.55 ? 0.72 : light > 0.2 ? 0.7 : 0.62);
}

/** 이 색 위에 그은 입과 감은 눈이 보이게 하는 선 */
export function lineOn(hex: string): string {
  return brightness(hex) < 0.32 ? blend(hex, '#fff3ea', 0.62) : blend(hex, INK, 0.85);
}
