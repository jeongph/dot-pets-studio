/** 도형. 어떤 점이 안에 있는지와, 그 점들이 들어 있는 범위로 나타낸다. */

export type Point = readonly [x: number, y: number];
/** 왼쪽, 위, 오른쪽, 아래 */
type Box = readonly [number, number, number, number];

export interface Shape {
  has(x: number, y: number): boolean;
  box: Box;
}

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** power가 2보다 크면 네모에 가까워지고, 기울이면 시계 방향으로 돈다. */
export function ellipse(cx: number, cy: number, rx: number, ry: number, { power = 2, turn = 0 } = {}): Shape {
  const cos = Math.cos(radians(turn));
  const sin = Math.sin(radians(turn));
  const reach = turn === 0 ? [rx, ry] : [Math.hypot(rx * cos, ry * sin), Math.hypot(rx * sin, ry * cos)];
  return {
    has(x, y) {
      const dx = x - cx;
      const dy = y - cy;
      return Math.abs((dx * cos + dy * sin) / rx) ** power + Math.abs((dy * cos - dx * sin) / ry) ** power <= 1;
    },
    box: [cx - reach[0]!, cy - reach[1]!, cx + reach[0]!, cy + reach[1]!],
  };
}

export const rect = (left: number, top: number, right: number, bottom: number): Shape => ({
  has: (x, y) => x >= left && x <= right && y >= top && y <= bottom,
  box: [left, top, right, bottom],
});

const boxOf = (points: readonly Point[], margin = 0): Box => [
  Math.min(...points.map(([x]) => x)) - margin,
  Math.min(...points.map(([, y]) => y)) - margin,
  Math.max(...points.map(([x]) => x)) + margin,
  Math.max(...points.map(([, y]) => y)) + margin,
];

export function polygon(...points: Point[]): Shape {
  return {
    has(x, y) {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
        const [xa, ya] = points[i]!;
        const [xb, yb] = points[j]!;
        if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) inside = !inside;
      }
      return inside;
    },
    box: boxOf(points),
  };
}

const STEPS = 28;

/** 점들을 부드럽게 잇는 베지어 곡선 위의 한 점. t는 0부터 1까지다. */
export function pointAt(points: readonly Point[], t: number): Point {
  let line = points;
  while (line.length > 1) line = line.slice(1).map(([x, y], k): Point => [line[k]![0] + (x - line[k]![0]) * t, line[k]![1] + (y - line[k]![1]) * t]);
  return line[0]!;
}

/** 어떤 점이 곡선의 어디쯤에 가까운지(0부터 1). 꼬리의 줄무늬를 길이 방향으로 나눌 때 쓴다. */
export function alongOf(points: readonly Point[]): (x: number, y: number) => number {
  const beads = Array.from({ length: STEPS + 1 }, (_, i) => pointAt(points, i / STEPS));
  return (x, y) => {
    const gaps = beads.map(([bx, by]) => (x - bx) ** 2 + (y - by) ** 2);
    return gaps.indexOf(Math.min(...gaps)) / STEPS;
  };
}

/** 곡선을 따라 그은 굵은 선. 굵기는 처음부터 끝까지 고르게 바뀐다. */
export function stroke(points: readonly Point[], start: number, end = start): Shape {
  const beads = Array.from({ length: STEPS + 1 }, (_, i) => [...pointAt(points, i / STEPS), start + ((end - start) * i) / STEPS] as const);
  return {
    has: (x, y) => beads.some(([bx, by, r]) => (x - bx) ** 2 + (y - by) ** 2 <= r * r),
    box: boxOf(beads.map(([x, y]): Point => [x, y]), Math.max(start, end)),
  };
}

export function union(...shapes: Shape[]): Shape {
  return {
    has: (x, y) => shapes.some((shape) => shape.has(x, y)),
    box: [
      Math.min(...shapes.map(({ box }) => box[0])),
      Math.min(...shapes.map(({ box }) => box[1])),
      Math.max(...shapes.map(({ box }) => box[2])),
      Math.max(...shapes.map(({ box }) => box[3])),
    ],
  };
}

/** 점들을 기준점 둘레로 돌린다. */
export function turned(points: readonly Point[], [px, py]: Point, degrees: number): Point[] {
  const frame = new Frame(px, py, degrees);
  return points.map(([x, y]) => frame.out(x - px, y - py));
}

/** 조건에 맞는 부분만 남긴다. */
export const clip = (shape: Shape, keep: (x: number, y: number) => boolean): Shape => ({
  has: (x, y) => keep(x, y) && shape.has(x, y),
  box: shape.box,
});

/**
 * 기준점을 옮기고 기울인 좌표계.
 * 머리는 가운데를 [0, 0]으로 두고 그린 뒤 이것으로 제자리에 놓는다. 고개를 기울이면 귀와 무늬도 함께 기운다.
 */
export class Frame {
  readonly x: number;
  readonly y: number;
  readonly #cos: number;
  readonly #sin: number;

  constructor(x: number, y: number, turn = 0) {
    this.x = x;
    this.y = y;
    this.#cos = Math.cos(radians(turn));
    this.#sin = Math.sin(radians(turn));
  }

  /** 안쪽 좌표를 판의 좌표로 */
  out(x: number, y: number): Point {
    return [this.x + x * this.#cos - y * this.#sin, this.y + x * this.#sin + y * this.#cos];
  }

  /** 판의 좌표를 안쪽 좌표로 */
  in(x: number, y: number): Point {
    const dx = x - this.x;
    const dy = y - this.y;
    return [dx * this.#cos + dy * this.#sin, dy * this.#cos - dx * this.#sin];
  }

  place(shape: Shape): Shape {
    const [left, top, right, bottom] = shape.box;
    return {
      has: (x, y) => shape.has(...this.in(x, y)),
      box: boxOf([this.out(left, top), this.out(right, top), this.out(left, bottom), this.out(right, bottom)]),
    };
  }

  /** 안쪽 좌표로 색을 정하는 함수를 판의 좌표로 부를 수 있게 한다. */
  paint(color: (x: number, y: number) => string): (x: number, y: number) => string {
    return (x, y) => color(...this.in(x, y));
  }
}
