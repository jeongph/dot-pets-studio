import type { Art } from './art.ts';
import type { Coat } from './coat.ts';
import { shade } from './color.ts';
import { drawLaptop, drawNeckwear, type Neck } from './gear.ts';
import { footAt, type SitPose, type WalkPose } from './poses.ts';
import type { PetRecipe } from './recipe.ts';
import { alongOf, ellipse, pointAt, polygon, stroke, union, type Point, type Shape } from './shapes.ts';

export interface Stage {
  art: Art;
  coat: Coat;
  recipe: PetRecipe;
}

/** 윤곽선까지 그려도 칸의 가장자리에 닿지 않는 범위 */
const LEFT = 1.6;
const RIGHT = 46.4;
export const FLOOR = 50.4;

/** 타원이 범위를 벗어나지 않게 가운데를 옮긴다. */
export const keepIn = ([x, y]: Point, rx: number, ry = rx): Point => [Math.max(LEFT + rx, Math.min(RIGHT - rx, x)), Math.min(FLOOR - ry, y)];

/** 몸의 폭에 곱하는 값 */
export const WIDTHS: Record<PetRecipe['build'], number> = { slim: 0.86, normal: 1, chubby: 1.15 };

/** 타원 둘레에 붙이는 털. 곱슬은 둥글게, 장모는 아래로 처진 뾰족한 결로 만든다. 짧은 털이면 빈 목록이다. */
export function fringe(coat: PetRecipe['coat'], cx: number, cy: number, rx: number, ry: number, angles: readonly number[], size = 1): Shape[] {
  if (coat === 'short') return [];
  return angles.map((degrees) => {
    const angle = (degrees * Math.PI) / 180;
    const [x, y] = [cx + Math.sin(angle) * rx, cy - Math.cos(angle) * ry];
    if (coat === 'curly') return ellipse(x, y, 2.4 * size, 2.4 * size);
    const [ox, oy] = [Math.sin(angle), -Math.cos(angle)];
    const tip: Point = [x + ox * 2.6 * size, y + (oy * 1.2 + 1.8) * size];
    return polygon([x - ox * 2 - oy * 2.2 * size, y - oy * 2 + ox * 2.2 * size - 1], [x - ox * 2 + oy * 2.2 * size, y - oy * 2 - ox * 2.2 * size - 1], tip);
  });
}

/** 온 둘레. 곱슬 털은 빈틈없이 두르고, 장모는 옆과 아래에만 둔다. */
export const around = (coat: PetRecipe['coat'], count = 14): number[] =>
  coat === 'curly' ? Array.from({ length: count }, (_, i) => (i * 360) / count) : [78, 104, 130, 230, 256, 282];

/** 꼬리. path는 뿌리에서 끝까지다. */
export function drawTail({ art, coat, recipe }: Stage, path: readonly Point[], thickness: number, seam = false): void {
  const along = alongOf(path);
  const paint = (x: number, y: number) => coat.tail(along(x, y));
  const options = { rim: true, seam };
  const furry = recipe.coat === 'short' ? 0 : 0.5;
  switch (recipe.tail) {
    case 'fluffy': {
      const rx = thickness + 1.2 + furry;
      const [x, y] = keepIn(pointAt(path, 0.72), rx, rx + 1.6);
      art.part(union(stroke(path, thickness, thickness * 0.8), ellipse(x, y, rx, rx + 1.6)), paint, options);
      break;
    }
    case 'curled': {
      const ring = 4.6 + furry;
      const [x, y] = keepIn(pointAt(path, 0.56), ring);
      art.part(union(stroke([path[0]!, [x, y]], thickness), ellipse(x, y, ring, ring)), (px, py) => coat.tail(Math.hypot(px - x, py - y) < 2.2 ? 1 : 0.4), options);
      art.part(ellipse(x + 0.2, y + 0.4, 1.3, 1.3), shade(coat.tail(1)));
      break;
    }
    case 'short': {
      const r = thickness + 1.1 + furry;
      const [x, y] = keepIn(pointAt(path, 0.22), r);
      // 몸이 날씬하거나 떠 있어도 떨어지지 않게 뿌리에서 이어 그린다.
      art.part(union(stroke([path[0]!, [x, y]], thickness), ellipse(x, y, r, r)), () => coat.tail(0.9), options);
      break;
    }
    default:
      art.part(stroke(path, thickness + furry * 0.6, thickness * 0.84 + furry), paint, options);
  }
}

/** 노트북과 자판을 두드리는 두 앞발. size는 앞발의 크기이고, 떼지 않은 발은 rest 높이에 있다. */
export function drawTyping({ art, coat }: Stage, { tap }: SitPose, [rx, ry]: Point, rest: number): void {
  drawLaptop(art, 47);
  for (const side of [-1, 1] as const) {
    const y = tap === (side < 0 ? 0 : 1) ? rest - 2 : rest;
    art.part(ellipse(24 + side * 11.4, y, rx, ry), (_, py) => coat.leg(side, y + ry - py), { seam: true, rim: true });
  }
}

// ---- 네발로 걷는 모습 ----

interface Leg {
  at: Point;
  /** 정면에서 볼 때 왼쪽에 있는 다리가 -1 */
  side: -1 | 1;
  late: boolean;
  /** 보는 사람에게서 먼 쪽이라 그늘진 다리 */
  far?: true;
}

interface Stance {
  hip: Point;
  chest: Point;
  hind: readonly Leg[];
  fore: readonly Leg[];
  /** 발이 앞으로 나갈 때 움직이는 거리 */
  stride: Point;
}

/** 걷는 방향마다 몸통과 네 발의 자리. 발은 [가로, 바닥] 위치다. */
const STANCES: Record<WalkPose['view'], Stance> = {
  side: {
    hip: [13, 35],
    chest: [29, 35],
    hind: [{ at: [14.5, 48], side: 1, late: true, far: true }, { at: [11.8, 48], side: -1, late: false }],
    fore: [{ at: [28, 48], side: 1, late: false, far: true }, { at: [29.6, 48], side: -1, late: true }],
    stride: [4, 0],
  },
  'front-side': {
    hip: [17, 33.5],
    chest: [26.5, 36],
    hind: [{ at: [21, 45], side: 1, late: true, far: true }, { at: [13.4, 46.4], side: -1, late: false }],
    fore: [{ at: [30.6, 47], side: 1, late: false }, { at: [23, 48.2], side: -1, late: true }],
    stride: [2.4, 0.6],
  },
  front: {
    hip: [24, 34],
    chest: [24, 36],
    hind: [{ at: [17.6, 45.4], side: -1, late: false, far: true }, { at: [30.4, 45.4], side: 1, late: true, far: true }],
    fore: [{ at: [20.4, 47.2], side: -1, late: true }, { at: [27.6, 47.2], side: 1, late: false }],
    stride: [0, 0.7],
  },
  'back-side': {
    hip: [18.5, 37.5],
    chest: [27, 34],
    hind: [{ at: [15, 47], side: 1, late: true }, { at: [22.6, 48.2], side: -1, late: false }],
    fore: [{ at: [25.4, 44.6], side: 1, late: false, far: true }, { at: [31, 45.4], side: -1, late: true, far: true }],
    stride: [2.4, -0.6],
  },
  back: {
    hip: [24, 37.5],
    chest: [24, 34],
    hind: [{ at: [20.2, 47.4], side: 1, late: false }, { at: [27.8, 47.4], side: -1, late: true }],
    fore: [{ at: [18, 45], side: 1, late: true, far: true }, { at: [30, 45], side: -1, late: false, far: true }],
    stride: [0, -0.7],
  },
};

/** 동물마다 다른 네발 몸의 크기 */
export interface Quadruped {
  hip: number;
  chest: number;
  /** 등이 휜 정도. 양수면 위로 둥글다. */
  arch: number;
  leg: number;
  paw: Point;
  /** 다리를 좌우로 벌린 정도 */
  spread: number;
  tail: number;
  tails: Record<WalkPose['view'], readonly Point[]>;
  necks: Record<WalkPose['view'], Neck>;
  drawHead(stage: Stage, view: WalkPose['view'], bob: number, step: number): void;
}

const shift = (points: readonly Point[], dx: number, dy: number): Point[] => points.map(([x, y]) => [x + dx, y + dy]);

export function drawWalk(stage: Stage, pose: WalkPose, spec: Quadruped): void {
  const { art, coat, recipe } = stage;
  const stance = STANCES[pose.view];
  const width = WIDTHS[recipe.build];
  const bob = pose.step % 2 === 1 ? -1 : 0;
  const towardBack = pose.view === 'back' || pose.view === 'back-side';
  const wide = pose.view === 'front' || pose.view === 'back';
  const [hx, hy] = stance.hip;
  const [cx, cy] = stance.chest;

  const drawLeg = ({ at: [x, ground], side, late, far }: Leg) => {
    const { swing, raise } = footAt(pose.step, late);
    const out = wide ? (x - 24) * (spec.spread * width - 1) : 0;
    const top: Point = [x + out, 37 + bob];
    const paw: Point = [x + out + swing * stance.stride[0], Math.min(FLOOR - spec.paw[1], ground + swing * stance.stride[1] - raise * 2.8)];
    const thick = spec.leg * (width * 0.5 + 0.5);
    const color = (_: number, y: number) => {
      const base = coat.leg(side, paw[1] + spec.paw[1] - y);
      return far ? shade(base) : base;
    };
    const toe = wide ? 0 : pose.view === 'side' ? 0.8 : 0.4;
    art.part(union(stroke([top, [top[0] + (paw[0] - top[0]) * 0.25, (top[1] + paw[1]) / 2], [paw[0], Math.min(FLOOR - thick, paw[1])]], thick), ellipse(paw[0] + toe, paw[1], ...spec.paw)), color, {
      seam: true,
    });
  };

  const drawBody = () => {
    const [rh, rc] = [spec.hip * (width * 0.6 + 0.4), spec.chest * (width * 0.6 + 0.4)];
    const spine: Point[] = [[hx, hy + bob], [(hx + cx) / 2, (hy + cy) / 2 + bob - spec.arch], [cx, cy + bob]];
    const trunk = wide ? ellipse(24, (hy + cy) / 2 + bob, rc * 1.22 * width, rc * 1.3) : stroke(spine, rh, rc);
    const middle: Point = [(hx + cx) / 2, (hy + cy) / 2 + bob];
    const fluff = wide
      ? fringe(recipe.coat, 24, middle[1], rc * 1.12 * width, rc * 1.2, around(recipe.coat))
      : [
          ...fringe(recipe.coat, hx, hy + bob, rh * 0.92, rh * 0.92, recipe.coat === 'curly' ? [180, 225, 270, 315, 0] : [150, 185, 250, 280]),
          ...fringe(recipe.coat, middle[0], middle[1], rh, rh * 0.94, recipe.coat === 'curly' ? [160, 200, 340, 20] : [165, 200]),
          ...fringe(recipe.coat, cx, cy + bob, rc * 0.92, rc * 0.92, recipe.coat === 'curly' ? [60, 100, 140, 180] : [80, 115, 150, 180]),
        ];
    // 비스듬히 선 몸은 짧아 보이므로 무늬의 자리를 옆모습 길이로 되돌려 묻는다.
    const stretch = wide ? 1 : 16 / (cx - hx);
    const lean = wide ? 0 : (cy - hy) / (cx - hx);
    art.part(union(trunk, ...fluff), (x, y) => coat.body((x - middle[0]) * stretch, y - middle[1] - (x - middle[0]) * lean, pose.view), { rim: true, seam: true });
  };

  const tail = () => drawTail(stage, shift(spec.tails[pose.view], [0, 0.8, 0, -0.8][pose.step]!, bob), spec.tail, towardBack);
  const neck = () => {
    const { path, front, hidden } = spec.necks[pose.view];
    drawNeckwear(art, recipe, { path: shift(path, 0, bob), front: [front[0], front[1] + bob], hidden: hidden ?? false });
  };

  if (towardBack) {
    spec.drawHead(stage, pose.view, bob, pose.step);
    stance.fore.forEach(drawLeg);
    drawBody();
    neck();
    stance.hind.forEach(drawLeg);
    tail();
    return;
  }
  tail();
  if (pose.view === 'side') {
    drawLeg(stance.hind[0]!);
    drawLeg(stance.fore[0]!);
    drawBody();
    drawLeg(stance.hind[1]!);
    drawLeg(stance.fore[1]!);
  } else {
    stance.hind.forEach(drawLeg);
    drawBody();
    stance.fore.forEach(drawLeg);
  }
  neck();
  spec.drawHead(stage, pose.view, bob, pose.step);
}
