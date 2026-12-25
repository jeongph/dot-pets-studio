import { createCanvas, type SKRSContext2D } from '@napi-rs/canvas';

export interface SpriteOptions {
  /** 그림 바깥에 한 칸 두르는 테두리 색 */
  outline?: string;
  dx?: number;
  dy?: number;
}

/**
 * 도트 그림용 펜. Canvas의 도형은 가장자리를 부드럽게 섞으므로, 여기서는 칸 단위로만 칠한다.
 * 좌표는 칸의 왼쪽 위가 기준이고 소수를 넣어도 칸에 맞춰 칠한다.
 */
export class PixelPen {
  readonly ctx: SKRSContext2D;
  readonly width: number;
  readonly height: number;

  constructor(ctx: SKRSContext2D, width: number, height: number) {
    this.ctx = ctx;
    this.width = width;
    this.height = height;
  }

  /** 조건에 맞는 칸을 모두 칠한다. 칸의 한가운데 좌표를 넘긴다. */
  fill(color: string, inside: (x: number, y: number) => boolean): void {
    this.ctx.fillStyle = color;
    for (let y = 0; y < this.height; y += 1) {
      let start = -1;
      for (let x = 0; x <= this.width; x += 1) {
        const hit = x < this.width && inside(x + 0.5, y + 0.5);
        if (hit && start < 0) start = x;
        if (!hit && start >= 0) {
          this.ctx.fillRect(start, y, x - start, 1);
          start = -1;
        }
      }
    }
  }

  dot(x: number, y: number, color: string): void {
    this.rect(x, y, 1, 1, color);
  }

  rect(x: number, y: number, width: number, height: number, color: string): void {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height));
  }

  /** 기울기는 라디안이고 시계 방향이 양수다. */
  ellipse(cx: number, cy: number, rx: number, ry: number, color: string, tilt = 0): void {
    if (rx <= 0 || ry <= 0) return;
    const cos = Math.cos(tilt);
    const sin = Math.sin(tilt);
    this.fill(color, (x, y) => {
      const dx = x - cx;
      const dy = y - cy;
      return ((dx * cos + dy * sin) / rx) ** 2 + ((dy * cos - dx * sin) / ry) ** 2 <= 1;
    });
  }

  polygon(points: ReadonlyArray<readonly [number, number]>, color: string): void {
    this.fill(color, (x, y) => {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
        const [xi, yi] = points[i]!;
        const [xj, yj] = points[j]!;
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    });
  }

  /** 두께가 있는 선. 양 끝은 둥글다. */
  line(x1: number, y1: number, x2: number, y2: number, thickness: number, color: string): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lengthSquared = dx * dx + dy * dy || 1;
    this.fill(color, (x, y) => {
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / lengthSquared));
      return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy)) <= thickness / 2;
    });
  }

  /** 따로 그린 조각에 테두리를 두른 뒤 지금 그림 위에 얹는다. */
  sprite(draw: (pen: PixelPen) => void, options: SpriteOptions = {}): void {
    const canvas = createCanvas(this.width, this.height);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const pen = new PixelPen(ctx, this.width, this.height);
    draw(pen);
    if (options.outline) pen.outline(options.outline);
    this.ctx.drawImage(canvas, Math.round(options.dx ?? 0), Math.round(options.dy ?? 0));
  }

  /** 지금까지 그린 그림의 바깥쪽 한 칸을 칠한다. */
  outline(color: string): void {
    const { data } = this.ctx.getImageData(0, 0, this.width, this.height);
    const filled = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < this.width && y < this.height && data[(y * this.width + x) * 4 + 3]! > 0;
    this.fill(color, (cx, cy) => {
      const x = Math.floor(cx);
      const y = Math.floor(cy);
      return !filled(x, y) && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1));
    });
  }
}
