import { createImage, type RgbaImage } from '../studio/raster.ts';
import { shade, toRgb } from './color.ts';
import type { Shape } from './shapes.ts';

export type Paint = string | ((x: number, y: number) => string);

interface PartOptions {
  /** 이미 칠한 곳과 맞닿는 자리에 경계선을 긋는다. 색을 주지 않으면 밑에 있던 색의 그늘을 쓴다. */
  seam?: string | boolean | undefined;
  /** 아래쪽 가장자리에 그늘을 넣는다. */
  rim?: boolean;
}

/** 도트 판 하나. 부위를 뒤에서 앞으로 겹쳐 칠하고 마지막에 바깥 윤곽선을 두른다. */
export class Art {
  readonly width: number;
  readonly height: number;
  readonly #pixels: Array<string | null>;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.#pixels = new Array<string | null>(width * height).fill(null);
  }

  get(x: number, y: number): string | null {
    return x < 0 || y < 0 || x >= this.width || y >= this.height ? null : this.#pixels[y * this.width + x]!;
  }

  set(x: number, y: number, color: string): void {
    if (x >= 0 && y >= 0 && x < this.width && y < this.height) this.#pixels[y * this.width + x] = color;
  }

  part(shape: Shape, paint: Paint, { seam, rim = false }: PartOptions = {}): void {
    const left = Math.max(0, Math.floor(shape.box[0]) - 1);
    const top = Math.max(0, Math.floor(shape.box[1]) - 1);
    const right = Math.min(this.width - 1, Math.ceil(shape.box[2]) + 1);
    const bottom = Math.min(this.height - 1, Math.ceil(shape.box[3]) + 1);
    const columns = right - left + 1;
    const mask: boolean[] = [];
    for (let y = top; y <= bottom; y += 1) for (let x = left; x <= right; x += 1) mask.push(shape.has(x + 0.5, y + 0.5));
    const inside = (x: number, y: number) =>
      x >= left && x <= right && y >= top && y <= bottom ? mask[(y - top) * columns + x - left]! : false;
    for (let y = top; y <= bottom; y += 1) {
      for (let x = left; x <= right; x += 1) {
        if (inside(x, y)) {
          const color = typeof paint === 'string' ? paint : paint(x + 0.5, y + 0.5);
          this.set(x, y, rim && !inside(x, y + 1) ? shade(color) : color);
        } else if (seam && (inside(x + 1, y) || inside(x - 1, y) || inside(x, y + 1) || inside(x, y - 1))) {
          const under = this.get(x, y);
          if (under) this.set(x, y, seam === true ? shade(under) : seam);
        }
      }
    }
  }

  /**
   * 글자로 찍은 작은 그림. 점과 빈칸은 비워 둔다. x, y는 그림의 가운데다.
   * 색 대신 함수를 주면 밑의 색을 보고 정한다. within을 주면 그 도형 안에만 찍는다.
   */
  stamp(x: number, y: number, rows: readonly string[], colors: Record<string, string | ((under: string) => string)>, within?: Shape): void {
    const left = Math.round(x - rows[0]!.length / 2);
    const top = Math.round(y - rows.length / 2);
    rows.forEach((row, dy) => {
      [...row].forEach((letter, dx) => {
        const color = colors[letter];
        if (!color || (within && !within.has(left + dx + 0.5, top + dy + 0.5))) return;
        const under = this.get(left + dx, top + dy);
        if (typeof color === 'string') this.set(left + dx, top + dy, color);
        else if (under) this.set(left + dx, top + dy, color(under));
      });
    });
  }

  /** 도형 안에서 이미 칠한 색을 바꾼다. */
  tint(shape: Shape, change: (color: string) => string): void {
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        const color = this.get(x, y);
        if (color && shape.has(x + 0.5, y + 0.5)) this.set(x, y, change(color));
      }
    }
  }

  /** 상하좌우로 이어진 덩어리마다 칠한 자리의 목록. 큰 것부터 준다. */
  pieces(): number[][] {
    const found: number[][] = [];
    const seen = new Set<number>();
    this.#pixels.forEach((color, start) => {
      if (!color || seen.has(start)) return;
      seen.add(start);
      const piece = [start];
      for (const at of piece) {
        const [x, y] = [at % this.width, Math.floor(at / this.width)];
        for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
          const next = ny * this.width + nx;
          if (!this.get(nx, ny) || seen.has(next)) continue;
          seen.add(next);
          piece.push(next);
        }
      }
      found.push(piece);
    });
    return found.sort((a, b) => b.length - a.length);
  }

  /** 뾰족한 털끝이 대각선으로만 이어져 점으로 떠 보이면 지운다. */
  dropCrumbs(): void {
    for (const piece of this.pieces().slice(1)) if (piece.length < 8) for (const at of piece) this.#pixels[at] = null;
  }

  outline(color: string): void {
    const edge: Array<[number, number]> = [];
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        if (!this.get(x, y) && (this.get(x + 1, y) || this.get(x - 1, y) || this.get(x, y + 1) || this.get(x, y - 1))) edge.push([x, y]);
      }
    }
    for (const [x, y] of edge) this.set(x, y, color);
  }

  /** 좌우를 뒤집은 사본 */
  mirrored(): Art {
    const copy = new Art(this.width, this.height);
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        const color = this.get(this.width - 1 - x, y);
        if (color) copy.set(x, y, color);
      }
    }
    return copy;
  }

  toImage(): RgbaImage {
    const image = createImage(this.width, this.height);
    this.#pixels.forEach((color, index) => {
      if (color) image.data.set([...toRgb(color), 255], index * 4);
    });
    return image;
  }
}
