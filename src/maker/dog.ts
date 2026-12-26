import { around, drawTail, drawTyping, drawWalk, fringe, WIDTHS, type Quadruped, type Stage } from './body.ts';
import { blend, brightness, INK, lineOn, shade } from './color.ts';
import { drawRoundEye, drawTear, NOSE_PINK } from './face.ts';
import { drawBow, drawGlasses, drawLens, drawNeckwear } from './gear.ts';
import type { Eyes, SitPose, WalkPose } from './poses.ts';
import type { PetRecipe } from './recipe.ts';
import { ellipse, Frame, polygon, rect, stroke, turned, union, type Point, type Shape } from './shapes.ts';

/**
 * 강아지. 앞으로 튀어나온 주둥이와 큰 코, 까만 눈, 내민 혀.
 * 넓은 가슴 옆으로 굵은 앞다리를 벌리고 앉는다. 귀는 늘어지거나 두툼하게 선다.
 */

interface Face {
  look: Point;
  eyes: Eyes;
  ears: number;
  tongue: boolean;
}

const mirror = (points: readonly Point[], side: number) => points.map(([x, y]): Point => [x * side, y]);

/** 늘어진 귀의 윤곽. path는 뿌리, 가운데, 끝이다. */
function hangingEar(recipe: PetRecipe, path: readonly Point[]): Shape {
  const curly = recipe.coat === 'curly';
  return union(stroke(path, 2.6, 3.5), ...fringe(recipe.coat, ...path[2]!, 2.6, 2.6, curly ? [90, 150, 210, 270] : [130, 180, 230], curly ? 1 : 0.8));
}

/** 귀 하나. side는 화면에서 본 쪽이라, 뒤에서 볼 때는 반대쪽 귀의 색을 쓴다. */
function drawEar({ art, coat, recipe }: Stage, head: Frame, side: -1 | 1, { look, ears }: Pick<Face, 'look' | 'ears'>, behind = false): void {
  const color = coat.ear(behind ? -side : side);
  const [dx, dy] = [-look[0] * 0.3, -look[1] * 0.35];
  const move = (points: readonly Point[]) => points.map(([x, y]): Point => [x + dx, y + dy]);
  if (recipe.ears === 'up') {
    const pivot: Point = [side * 7, -4];
    const place = (points: readonly Point[]) => move(turned(mirror(points, side), pivot, side * ears * 62));
    const [tip] = place([[8.9, -11.7]]);
    art.part(head.place(union(polygon(...place([[2.4, -6.2], [11.6, -1.6], [9.8, -12], [8, -12.6]])), ellipse(tip![0], tip![1], 1.3, 1.3))), color);
    if (!behind) art.part(head.place(polygon(...place([[5.6, -6.6], [9.6, -5], [8.8, -10.2]]))), blend('#e9a79c', color, brightness(color) < 0.4 ? 0.5 : 0.25));
    return;
  }
  // 늘어진 귀는 기운이 없으면 얼굴 쪽으로 더 처진다.
  const swing = ears * 1.6;
  const long = recipe.coat === 'long' ? 2.4 : 0;
  const path = move(mirror([[8.4, -7.6 + swing], [13.6 - swing * 0.4, -7 + swing], [13.2 - swing * 0.6, 3.8 + swing + long]], side));
  art.part(head.place(hangingEar(recipe, path)), color, { seam: shade(color), rim: true });
}

/** 귀가 선 강아지는 볼까지 하얀 시바 얼굴, 늘어진 강아지는 콧등이 하얀 비글 얼굴이 된다. */
function isLight({ coat, recipe }: Stage, x: number, y: number): boolean {
  if (!coat.lightFace) return false;
  if (recipe.ears === 'up') return (x / 9.4) ** 2 + ((y - 7.4) / 5.4) ** 2 <= 1 || ((Math.abs(x) - 10.4) / 3.4) ** 2 + ((y - 4.4) / 3.8) ** 2 <= 1;
  return Math.abs(x) < 1.4 + Math.max(0, y + 1.6) * 0.5;
}

function muzzleColor({ coat, recipe }: Stage): string {
  if (coat.lightFace) return coat.light;
  return recipe.pattern === 'points' ? coat.mark : blend(coat.fur, '#fff6e6', 0.45);
}

const hasBrows = ({ coat, recipe }: Stage) => coat.lightFace && recipe.ears === 'up' && recipe.pattern !== 'half';

function headShape({ recipe }: Stage, scale = 1) {
  const { coat, build } = recipe;
  const cheek = build === 'chubby' ? 1.06 : 1;
  const base =
    recipe.ears === 'up'
      ? [ellipse(0, 0.2, 10.8 * scale, 9, { power: 2.2 }), ellipse(0, 4, 12.2 * scale * cheek, 6.4)]
      : [ellipse(0, 0, 10.8 * scale, 9.4, { power: 2.5 }), ellipse(0, 4.4, 10 * scale * cheek, 6)];
  if (coat === 'curly') return union(...base, ellipse(0, -8.4, 6.6, 3.4), ...fringe('curly', 0, -0.6, 9.8 * scale, 8, around('curly', 15), 1.05));
  return union(...base, ...fringe(coat, 0, 3, 11 * scale, 7, [96, 122, 238, 264], 1.2));
}

function drawFace(stage: Stage, head: Frame, face: Face): void {
  const { art, coat, recipe } = stage;
  const [lx, ly] = face.look;
  const upright = recipe.ears === 'up';
  if (upright) for (const side of [-1, 1] as const) drawEar(stage, head, side, face);
  const color = (x: number, y: number) => (isLight(stage, x - lx, y - ly) ? coat.light : coat.head(x - lx, y - ly));
  art.part(head.place(headShape(stage)), head.paint(color), { seam: true, rim: true });
  if (recipe.coat === 'long') art.stamp(...head.out(lx * 0.4, -8.4), ['.F.F.', 'FF.FF'], { F: shade(coat.head(0, -8)) });

  // 주둥이는 얼굴보다 앞에 있어 고개를 돌릴 때 더 많이 움직인다.
  const small = recipe.coat === 'curly';
  const muzzle = muzzleColor(stage);
  const [mx, my] = [lx * 1.45, 6.4 + ly * 1.25];
  const blended = small || (coat.lightFace && upright);
  art.part(head.place(ellipse(mx, my, small ? 5.4 : 6.2, small ? 3.9 : 4.7, { power: 2.3 })), muzzle, { rim: true, seam: blended ? undefined : blend(muzzle, shade(coat.fur), 0.4) });
  if (!upright) for (const side of [-1, 1] as const) drawEar(stage, head, side, face);

  if (hasBrows(stage)) for (const side of [-1, 1] as const) art.stamp(...head.out(side * 5.3 + lx, -4.4 + ly), ['BBB', 'BBB'], { B: coat.light });
  const eyes = ([-1, 1] as const).map((side): Point => head.out(side * 6 + lx * (side * lx > 0 ? 0.75 : 1), -0.2 + ly));
  eyes.forEach((at, index) => {
    const side = index === 0 ? -1 : 1;
    drawRoundEye(art, at, { state: face.eyes, iris: recipe.eyes, around: color(side * 6 + lx, -0.2 + ly), side, narrow: side * lx > 3.2 });
  });
  const nose = recipe.nose === 'pink' ? NOSE_PINK : INK;
  const [nx, ny] = [lx * 1.65, 3.7 + ly * 1.4];
  art.stamp(...head.out(nx, ny), ['KHKK', 'KKKK', '.KK.'], { K: nose, H: blend(nose, '#ffffff', 0.45) });
  const line = lineOn(muzzle);
  if (face.eyes === 'shut') art.stamp(...head.out(nx, ny + 3), ['.LLLL.', 'L....L'], { L: line });
  else {
    art.stamp(...head.out(nx, ny + 3.2), ['...LL...', 'L..LL..L', '.LL..LL.'], { L: line });
    if (face.tongue) art.stamp(...head.out(nx, ny + 5.6), ['TT', 'TT', 'DD'], { T: '#f07f8f', D: '#d9607a' });
  }
  drawGlasses(stage, eyes, 8);
  drawBow(art, recipe, head.out(coat.sign * 6 - lx * 0.3, -8.8 - ly * 0.3));
}

function drawProfile(stage: Stage, head: Frame, ears: number): void {
  const { art, coat, recipe } = stage;
  const near = coat.ear(-1);
  const upright = recipe.ears === 'up';
  // 리본은 한쪽 귀에만 달려 있어, 그 귀가 먼 쪽이면 머리 뒤로 조금만 보인다.
  const bowBehind = coat.sign > 0;
  if (upright) {
    const lean = (points: readonly Point[], pivot: Point) => turned(points, pivot, -ears * 26);
    art.part(head.place(polygon(...lean([[-6.4, -3.8], [-1.4, -6.8], [-4.2, -12.2], [-5.8, -12]], [-4, -6]))), shade(coat.ear(1)));
    if (bowBehind) drawBow(art, recipe, head.out(-5, -9.4));
    const [tip] = lean([[1.3, -12.2]], [0.6, -6]);
    art.part(head.place(union(polygon(...lean([[-3, -5.4], [4.6, -5.8], [2.2, -12.8], [0.4, -12.8]], [0.6, -6])), ellipse(tip![0], tip![1], 1.3, 1.3))), near);
  } else if (bowBehind) drawBow(art, recipe, head.out(-2.4, -9.4));
  const muzzle = muzzleColor(stage);
  const paint = (x: number, y: number) => {
    if (coat.lightFace && (upright ? ((x - 3.6) / 7) ** 2 + ((y - 6.2) / 4.6) ** 2 <= 1 : x > 5.2)) return coat.light;
    return coat.head(-(10.6 - x), y);
  };
  const fluff =
    recipe.coat === 'curly'
      ? [ellipse(-0.4, -8, 5, 3), ...fringe('curly', -0.6, -0.8, 7.6, 7.2, [170, 200, 230, 260, 290, 320, 350, 20, 45])]
      : fringe(recipe.coat, -0.6, 1.6, 7.8, 6.8, [190, 215, 240, 262], 1.1);
  art.part(head.place(union(ellipse(0, 0, 8.8, 8.6, { power: 2.3 }), ...fluff)), head.paint(paint), { seam: true, rim: true });
  const short = recipe.coat === 'curly';
  art.part(head.place(stroke([[4.6, 4.2], [10.1, 4.6]], short ? 3.1 : 3.7, short ? 2.7 : 3)), muzzle, { rim: true });
  if (!upright) {
    const swing = ears * 3;
    const path: Point[] = [[-2.8, -6.8], [-7 - swing * 0.4, -4.8], [-6.4 - swing, 4.2 - swing * 0.5 + (recipe.coat === 'long' ? 2 : 0)]];
    art.part(head.place(hangingEar(recipe, path)), near, { seam: shade(near), rim: true });
  }
  if (hasBrows(stage)) art.stamp(...head.out(4.4, -4.6), ['BBB', 'BBB'], { B: coat.light });
  const eye = head.out(4.6, -0.7);
  drawRoundEye(art, eye, { state: 'open', iris: recipe.eyes, around: paint(4.6, -0.7), side: 1 });
  const nose = recipe.nose === 'pink' ? NOSE_PINK : INK;
  art.stamp(...head.out(12, 2.2), ['KKK', 'KKK'], { K: nose });
  art.stamp(...head.out(8.1, 6.7), ['LLLLL'], { L: lineOn(muzzle) });
  art.stamp(...head.out(8.8, 8.2), ['TT', 'TT'], { T: '#f07f8f' });
  drawGlasses(stage, [eye], 8, head.out(-4, -1.6));
  if (!bowBehind) drawBow(art, recipe, head.out(-1.4, -8.2));
}

function drawBehind(stage: Stage, head: Frame, turn: number, ears: number): void {
  const { art, coat, recipe } = stage;
  const look: Point = [-turn, 0];
  if (turn > 0) {
    art.part(head.place(ellipse(11.4, 4.4, 4, 3)), muzzleColor(stage), { rim: true });
    art.stamp(...head.out(14.6, 3), ['KK', 'KK'], { K: recipe.nose === 'pink' ? NOSE_PINK : INK });
  }
  const drawEars = () => ([-1, 1] as const).forEach((side) => drawEar(stage, head, side, { look, ears }, true));
  if (recipe.ears === 'up') drawEars();
  art.part(head.place(headShape(stage, 0.97)), head.paint((x, y) => coat.head(-x, y, true)), { seam: true, rim: true });
  if (recipe.ears === 'down') drawEars();
  drawBow(art, recipe, head.out(-coat.sign * 6, -8.8));
}

const WALK: Quadruped = {
  hip: 6.5,
  chest: 7.5,
  arch: 0.6,
  leg: 2.4,
  paw: [3, 1.8],
  spread: 1.14,
  tail: 2.4,
  tails: {
    side: [[10, 33], [4.6, 30.4], [4.4, 23], [6.6, 18.5]],
    'front-side': [[13, 32], [5.6, 30], [5.4, 22], [9, 17]],
    front: [[29, 34], [39, 36], [42, 28], [41.6, 20]],
    'back-side': [[14, 34], [6, 32], [5.6, 23], [9, 17.5]],
    back: [[24, 38], [23, 31], [31, 30], [31, 19]],
  },
  necks: {
    side: { path: [[22.5, 27], [27, 31.4], [36, 31]], front: [34, 32] },
    'front-side': { path: [[19.5, 29], [26, 33.6], [34.5, 31.6]], front: [29, 33.4] },
    front: { path: [[14.6, 29], [24, 34], [33.4, 29]], front: [24, 32.6] },
    'back-side': { path: [[19, 27.6], [26, 30.6], [35, 29]], front: [0, 0], hidden: true },
    back: { path: [[15, 27.8], [24, 30], [33, 27.8]], front: [0, 0], hidden: true },
  },
  drawHead(stage: Stage, view: WalkPose['view'], bob: number, step: number) {
    const ears = step % 2 === 1 ? 0.3 : 0;
    const face = { eyes: 'open', ears: recipeEars(stage, ears), tongue: true } as const;
    if (view === 'side') drawProfile(stage, new Frame(30.8, 19.4 + bob), ears);
    else if (view === 'front') drawFace(stage, new Frame(24, 19.6 + bob), { ...face, look: [0, 1] });
    else if (view === 'front-side') drawFace(stage, new Frame(28, 19.8 + bob), { ...face, look: [3.8, 0.6] });
    else if (view === 'back') drawBehind(stage, new Frame(24, 18.6 + bob), 0, ears);
    else drawBehind(stage, new Frame(27.4, 18.8 + bob), 2.4, ears);
  },
};

/** 걸을 때 선 귀는 조금만, 늘어진 귀는 위아래로 출렁인다. */
const recipeEars = ({ recipe }: Stage, ears: number) => (recipe.ears === 'up' ? ears * 0.5 : -ears);

/** 앉은 모습의 꼬리. 기운이 없으면 바닥에 늘어뜨린다. */
const sitTail = ({ wag, ears }: SitPose): Point[] =>
  ears === 1 ? [[31, 46], [37, 47.4], [42, 47.6], [43.6, 43.6]] : [[31, 45], [38, 45.4], [41 + wag * 0.6, 36], [41.4 + wag * 1.6, 30.4 + Math.abs(wag) * 0.6]];

function sit(stage: Stage, pose: SitPose): void {
  const { art, coat, recipe } = stage;
  const width = WIDTHS[recipe.build];
  const up = -pose.lift;
  const air = pose.lift > 0;
  const down = pose.crouch;
  const sides = [-1, 1] as const;

  drawTail(stage, sitTail(pose).map(([x, y]): Point => [x, y + up]), 2.4);
  if (air) {
    for (const side of sides) {
      const foot: Point = [24 + side * 6.4, 47.2 + up];
      art.part(union(stroke([[24 + side * 5, 41 + up], foot], 2.9), ellipse(foot[0], foot[1], 3.4, 2.2)), (_, y) => coat.leg(side, 49.4 + up - y), { seam: true });
    }
  } else {
    for (const side of sides) {
      const haunch = ellipse(24 + side * 9.4 * width, 45, 4.6, 4.8 - down * 0.3);
      art.part(haunch, (x, y) => (y > 47.4 ? coat.leg(side, 49.4 - y) : coat.body((x - 24) / width, y - 36, 'front')), { rim: true });
    }
  }
  const middle = 37.4 + down / 2 + up;
  const height = (air ? 9.4 : 10.8) - down / 2;
  const angles = recipe.coat === 'curly' ? [60, 90, 120, 150, 210, 240, 270, 300] : [96, 126, 234, 264];
  const body = union(
    ellipse(24, middle - (air ? 2 : 0), 9.4 * width, height),
    ellipse(24, 33 + down + up, 8.8 * width, 5.6),
    ...fringe(recipe.coat, 24, middle, 9 * width, height * 0.86, angles),
  );
  art.part(body, (x, y) => coat.body((x - 24) / width, y - 36 - up, 'front'), { rim: true, seam: true });
  if (recipe.coat === 'long') {
    const ruff = union(ellipse(24, 32.4 + down + up, 7.4 * width, 5.4), ...fringe('long', 24, 32.4 + down + up, 7.4 * width, 5.4, [115, 148, 180, 212, 245], 1.15));
    art.part(ruff, coat.lightBelly ? coat.light : blend(coat.fur, '#ffffff', 0.22), { rim: true });
  }

  const apart = 5.4 * (width * 0.6 + 0.4);
  const shoulderOf = (side: -1 | 1): Point => [24 + side * apart, 37 + down + up];
  /** 든 앞발의 자리. 어깨를 가운데로 돌며 올라간다. */
  const raisedPaw = (side: -1 | 1): Point => {
    const angle = (pose.paws[side < 0 ? 0 : 1] * 118 * Math.PI) / 180;
    const [x, y] = shoulderOf(side);
    return [x + side * Math.sin(angle) * 9.6, y + Math.cos(angle) * 10.4];
  };
  const drawPaw = (side: -1 | 1) => {
    if (pose.prop === 'laptop') return;
    const raise = pose.paws[side < 0 ? 0 : 1];
    if (raise === 0 && !air) {
      const x = 24 + side * apart;
      art.part(union(rect(x - 2.4, 37.5 + down, x + 2.4, 48), ellipse(x + side * 0.4, 47.8, 3.5, 2.2)), (_, y) => coat.leg(side, 50 - y), { seam: true });
      return;
    }
    const [shoulder, paw] = [shoulderOf(side), raisedPaw(side)];
    const reach = Math.hypot(paw[0] - shoulder[0], paw[1] - shoulder[1]);
    art.part(union(stroke([shoulder, paw], 2.5), ellipse(paw[0], paw[1], 3.3, 3)), (x, y) => coat.leg(side, reach + 3 - Math.hypot(x - shoulder[0], y - shoulder[1])), { seam: true });
    if (raise > 0.7 && !pose.prop) art.stamp(paw[0], paw[1], ['P.P', '.P.'], { P: blend('#6b4a52', coat.leg(side, 1), 0.2) });
  };
  const high = (side: -1 | 1) => pose.paws[side < 0 ? 0 : 1] > 0.4;
  for (const side of sides) if (!high(side)) drawPaw(side);

  const neckY = 30.6 + down + up + pose.nod[1] * 0.5;
  drawNeckwear(art, recipe, { path: [[15, neckY - 2], [24, neckY + 2.6], [33, neckY - 2]], front: [24, neckY + 1] }, body);

  const tilt = (pose.tilt * Math.PI) / 180;
  const head = new Frame(24 + pose.nod[0] + Math.sin(tilt) * 8, 18.8 + down + up + pose.nod[1], pose.tilt);
  drawFace(stage, head, { look: pose.look, eyes: pose.eyes, ears: pose.ears, tongue: !pose.prop });
  if (pose.tear !== undefined) for (const side of sides) drawTear(art, head.out(side * 7.6 + pose.look[0], 3 + pose.look[1]), pose.tear * (side < 0 ? 1 : 0.6), side);

  if (pose.prop === 'laptop') drawTyping(stage, pose, [3.4, 2.9], 46.2);
  for (const side of sides) if (high(side)) drawPaw(side);
  if (pose.prop === 'lens') drawLens(art, head.out(-6 + pose.look[0], -0.2 + pose.look[1]), raisedPaw(-1));
}

export const dog = { sit, walk: (stage: Stage, pose: WalkPose) => drawWalk(stage, pose, WALK) };
