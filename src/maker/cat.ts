import { around, drawTail, drawTyping, drawWalk, fringe, WIDTHS, type Quadruped, type Stage } from './body.ts';
import { blend, brightness, INK, lineOn, shade } from './color.ts';
import { drawBlush, drawCatEye, drawTear, NOSE_PINK, PINK } from './face.ts';
import { drawBow, drawGlasses, drawLens, drawNeckwear } from './gear.ts';
import type { Eyes, SitPose, WalkPose } from './poses.ts';
import { ellipse, Frame, polygon, rect, stroke, turned, union, type Point } from './shapes.ts';

/**
 * 고양이. 넓고 납작한 얼굴에 세모 귀, 홍채가 보이는 큰 눈, 작은 코.
 * 앞다리를 가지런히 모으고 앉고, 가는 다리와 긴 꼬리로 걷는다.
 */

interface Face {
  look: Point;
  pupil?: Point;
  eyes: Eyes;
  /** 귀가 누운 정도 */
  ears: number;
}

/** 귀 하나. side는 화면에서 본 쪽이라, 뒤에서 볼 때는 반대쪽 귀의 색을 쓴다. 접힌 귀는 이마 쪽으로 꺾여 짧은 덮개처럼 보인다. */
function drawEar({ art, coat, recipe }: Stage, head: Frame, side: -1 | 1, { look, ears }: Pick<Face, 'look' | 'ears'>, behind = false): void {
  const color = coat.ear(behind ? -side : side);
  // 접힌 귀는 이미 누워 있어, 기운이 없으면 옆으로 조금 처지기만 한다.
  const folded = recipe.ears === 'down';
  const [dx, dy] = [-look[0] * 0.3 + (folded ? side * ears * 0.8 : 0), -look[1] * 0.35 + (folded ? ears * 1.4 : 0)];
  const place = (points: readonly Point[]) =>
    head.place(polygon(...turned(points, [side * 7.6, -4.8], side * ears * (folded ? 10 : 58)).map(([x, y]): Point => [x + dx, y + dy])));
  const mirror = (points: readonly Point[]) => points.map(([x, y]): Point => [x * side, y]);
  if (folded) {
    if (behind) art.part(place(mirror([[3, -6.6], [12.4, -3], [11.4, -8.4], [7.8, -10.6]])), color);
    else art.part(place(mirror([[3, -8.8], [7.8, -10.8], [11.6, -8.2], [12.8, -2.4], [7.6, -4.8]])), color, { seam: shade(color), rim: true });
    return;
  }
  art.part(place(mirror([[2.6, -7], [12.8, -2.4], [12.2, -14.1], [10.6, -14.3]])), color);
  if (!behind) art.part(place(mirror([[5.8, -7.9], [11.2, -5.5], [10.9, -11.7]])), blend(PINK, color, brightness(color) < 0.4 ? 0.45 : 0.1));
}

const lightAt = (stage: Stage, x: number, y: number) => {
  const { coat, recipe } = stage;
  if (!coat.lightFace) return false;
  if ((x / 6.6) ** 2 + ((y - 6) / 4.8) ** 2 <= 1) return true;
  // 검은 고양이는 콧등까지 하얀 턱시도로 만든다.
  return recipe.pattern === 'solid' && brightness(coat.fur) < 0.42 && Math.abs(x) < 1.1 + (y + 9.5) * 0.16;
};

function headShape(stage: Stage, slim: number) {
  const { coat, build } = stage.recipe;
  const cheek = (build === 'chubby' ? 13.6 : 12.9) * slim;
  const tufts = coat === 'long' ? fringe('long', 0, 2.4, cheek - 0.4, 7.2, [100, 122, 238, 260], 1.15) : fringe(coat, 0, 0.6, cheek - 1.2, 8.4, around('curly', 16));
  return union(ellipse(0, 0, 12.6 * slim, 9.4, { power: 2.3 }), ellipse(0, 3, cheek, 6.2), ...tufts);
}

function drawFace(stage: Stage, head: Frame, face: Face): void {
  const { art, coat, recipe } = stage;
  const [lx, ly] = face.look;
  const upright = recipe.ears === 'up';
  if (upright) for (const side of [-1, 1] as const) drawEar(stage, head, side, face);
  const color = (x: number, y: number) => (lightAt(stage, x - lx, y - ly) ? coat.light : coat.head(x - lx, y - ly));
  const shape = head.place(headShape(stage, 1));
  art.part(shape, head.paint(color), { seam: true, rim: true });
  if (!upright) for (const side of [-1, 1] as const) drawEar(stage, head, side, face);
  if (recipe.coat === 'long') art.stamp(...head.out(lx * 0.4, -8.6), ['.F.F.', 'FF.FF'], { F: shade(coat.head(0, -8)) });

  if (brightness(coat.fur) > 0.42 && recipe.pattern !== 'points') {
    for (const side of [-1, 1]) drawBlush(art, head.out(side * 9.8 + lx * 0.8, 4.9 + ly), 2, shape);
  }
  const eyes = ([-1, 1] as const).map((side): Point => {
    const away = side * lx > 0;
    return head.out(side * 6.5 + lx * (away ? 0.72 : 1), 0.6 + ly);
  });
  eyes.forEach((at, index) => {
    const side = index === 0 ? -1 : 1;
    drawCatEye(art, at, { state: face.eyes, iris: recipe.eyes, around: color(side * 6.5 + lx, 0.6 + ly), side, narrow: side * lx > 3.2, ...(face.pupil && { pupil: face.pupil }) });
  });
  const mouth = lineOn(color(lx, 6.5 + ly));
  const nose = recipe.nose === 'pink' ? NOSE_PINK : INK;
  const rows = face.eyes === 'shut' ? ['.NN.', '.MM.', 'M..M'] : face.eyes === 'happy' ? ['.NN.', 'M..M', '.TT.'] : ['.NN.', 'M..M', '.MM.'];
  art.stamp(...head.out(lx * 1.15, 5 + ly), rows, { N: nose, M: mouth, T: '#e0607a' });
  drawGlasses(stage, eyes, 9);
  drawBow(art, recipe, head.out(coat.sign * 7 - lx * 0.3, -9.2 - ly * 0.3));
}

function drawProfile(stage: Stage, head: Frame, ears: number): void {
  const { art, coat, recipe } = stage;
  const near = coat.ear(-1);
  const farColor = shade(coat.ear(1));
  const lean = -ears * 16;
  const ear = (points: readonly Point[], pivot: Point) => head.place(polygon(...turned(points, pivot, lean)));
  // 리본은 한쪽 귀에만 달려 있어, 그 귀가 먼 쪽이면 머리 뒤로 조금만 보인다.
  const bowBehind = coat.sign > 0;
  if (recipe.ears === 'up') {
    art.part(ear([[-7.6, -5], [-1.6, -8], [-5.8, -14], [-7, -14]], [-4, -7]), farColor);
    if (bowBehind) drawBow(art, recipe, head.out(-5.4, -9.6));
    art.part(ear([[-3.6, -6.4], [6.2, -6.6], [4.2, -15.4], [2.8, -15.6]], [1, -7]), near);
    art.part(ear([[-0.6, -7.8], [4.4, -7.8], [3.3, -12.6]], [1, -7]), blend(PINK, near, brightness(near) < 0.4 ? 0.45 : 0.1));
  } else if (bowBehind) drawBow(art, recipe, head.out(-3, -9.4));
  const paint = (x: number, y: number) =>
    coat.lightFace && ((x - 7.4) / 5.4) ** 2 + ((y - 4.7) / 4.2) ** 2 <= 1 ? coat.light : coat.head(-(10 - x), y);
  const fluff = recipe.coat === 'long' ? fringe('long', -0.6, 1.4, 8.6, 6.8, [205, 235, 262], 1.1) : fringe(recipe.coat, -0.5, 0, 8.4, 7.4, [180, 210, 240, 270, 300, 330, 0, 30]);
  art.part(head.place(union(ellipse(0, 0, 9.4, 8.4, { power: 2.2 }), ellipse(7.2, 3.4, 3.6, 3), ...fluff)), head.paint(paint), { seam: true, rim: true });
  if (recipe.ears === 'down') art.part(head.place(polygon([-2.4, -7.6], [2.4, -10], [6, -8.4], [5.4, -3.6], [1.6, -4.4])), near, { seam: shade(near), rim: true });
  const eye = head.out(3.9, 0);
  drawCatEye(art, eye, { state: 'open', iris: recipe.eyes, around: paint(3.9, 0), side: 1 });
  art.stamp(...head.out(9.4, 3), ['NN', '.M'], { N: recipe.nose === 'pink' ? NOSE_PINK : INK, M: lineOn(paint(9, 4)) });
  art.stamp(...head.out(7.4, 5.5), ['MM'], { M: lineOn(paint(8, 5)) });
  drawGlasses(stage, [eye], 9, head.out(-5, -1));
  if (!bowBehind) drawBow(art, recipe, head.out(-1.4, -8.6));
}

function drawBehind(stage: Stage, head: Frame, turn: number, ears: number): void {
  const { art, coat, recipe } = stage;
  const face = { look: [-turn, 0] as const, ears };
  if (turn > 0) {
    // 비스듬히 뒤에서 보면 볼 너머로 주둥이가 조금 보인다.
    art.part(head.place(ellipse(11.4, 3.4, 3, 2.7)), coat.lightFace ? coat.light : coat.head(-1, 6), { rim: true });
  }
  for (const side of [-1, 1] as const) drawEar(stage, head, side, face, true);
  art.part(head.place(headShape(stage, 0.97)), head.paint((x, y) => coat.head(-x, y, true)), { seam: true, rim: true });
  drawBow(art, recipe, head.out(-coat.sign * 7, -9));
}

const WALK: Quadruped = {
  hip: 6,
  chest: 5.6,
  arch: 1.3,
  leg: 1.9,
  paw: [2.5, 1.5],
  spread: 1,
  tail: 2.1,
  tails: {
    side: [[10, 34], [3, 33], [3.4, 22], [8, 16.5]],
    'front-side': [[13, 33], [5, 32], [5, 21], [10, 15.5]],
    front: [[28, 35], [40, 37], [42.4, 27], [40, 18]],
    'back-side': [[15, 35], [5, 34], [5, 23], [10, 16.5]],
    back: [[24, 39], [22, 30], [33, 30], [31, 17]],
  },
  necks: {
    side: { path: [[25.5, 28.6], [29, 32.4], [36.5, 31.8]], front: [35, 33] },
    'front-side': { path: [[21.5, 31], [27, 34.4], [34, 33]], front: [29.6, 34.6] },
    front: { path: [[16, 31], [24, 35], [32, 31]], front: [24, 34] },
    'back-side': { path: [[21, 28.4], [27, 31.4], [34, 30]], front: [0, 0], hidden: true },
    back: { path: [[16.5, 28.6], [24, 30.8], [31.5, 28.6]], front: [0, 0], hidden: true },
  },
  drawHead(stage: Stage, view: WalkPose['view'], bob: number, step: number) {
    const ears = step % 2 === 1 ? 0.18 : 0;
    if (view === 'side') drawProfile(stage, new Frame(33.6, 22 + bob), ears);
    else if (view === 'front') drawFace(stage, new Frame(24, 22 + bob), { look: [0, 1], eyes: 'open', ears });
    else if (view === 'front-side') drawFace(stage, new Frame(28.6, 22 + bob), { look: [4, 0.8], pupil: [1, 0], eyes: 'open', ears });
    else if (view === 'back') drawBehind(stage, new Frame(24, 20 + bob), 0, ears);
    else drawBehind(stage, new Frame(28.4, 20 + bob), 2.4, ears);
  },
};

/** 앉은 모습의 꼬리. 몸 옆으로 말아 올리고, 기운이 없으면 바닥에 늘어뜨린다. */
const sitTail = ({ wag, ears, lift }: SitPose, base: number): Point[] =>
  ears === 1
    ? [[base, 46.6], [38, 48], [43, 48.2], [44, 44]]
    : [lift > 0 ? [28.4, 41.6] : [base, 46], [41.6, 48.6], [43 - Math.max(0, wag), 38], [38 + wag * 2, 31.5 - Math.abs(wag)]];

function sit(stage: Stage, pose: SitPose): void {
  const { art, coat, recipe } = stage;
  const width = WIDTHS[recipe.build];
  const up = -pose.lift;
  const air = pose.lift > 0;
  const down = pose.crouch;
  const paws = [-1, 1] as const;

  drawTail(stage, sitTail(pose, 24 + 7 * width).map(([x, y]): Point => [x, y + up]), 2.1);
  if (air) {
    for (const side of paws) {
      const foot: Point = [24 + side * 6, 47.4 + up];
      art.part(union(stroke([[24 + side * 4.4, 41 + up], foot], 2.5), ellipse(foot[0], foot[1], 3, 2)), (_, y) => coat.leg(side, 49.4 + up - y), { seam: true });
    }
  }
  const middle = 36 + down / 2 + up;
  const haunch = 6.8 * width;
  const trunk = air
    ? ellipse(24, 34.6 + up, 7.4 * width, 9.8)
    : union(ellipse(24, middle, 7.4 * width, 11 - down / 2), ellipse(24 - haunch, 43.4, 5.6 * width, 6 - down * 0.4), ellipse(24 + haunch, 43.4, 5.6 * width, 6 - down * 0.4));
  const [fy, frx] = air ? [38 + up, 6.6 * width] : [41.6, 10.6 * width];
  const fluff = fringe(recipe.coat, 24, fy, frx, 6, recipe.coat === 'curly' ? [70, 100, 125, 235, 260, 290] : [92, 268]);
  const ruff = recipe.coat === 'long' ? fringe('long', 24, 32 + down + up, 6.6 * width, 5, [120, 150, 180, 210, 240], 1.1) : [];
  const body = union(trunk, ...fluff);
  art.part(body, (x, y) => coat.body((x - 24) / width, y - middle, 'front'), { rim: true, seam: air });
  if (ruff.length > 0) art.part(union(ellipse(24, 32 + down + up, 6.6 * width, 5), ...ruff), coat.lightBelly ? coat.light : blend(coat.fur, '#ffffff', 0.22), { rim: true });

  /** 든 앞발의 자리. 어깨를 가운데로 돌며 올라간다. */
  const raisedPaw = (side: -1 | 1): Point => {
    const angle = (pose.paws[side < 0 ? 0 : 1] * 122 * Math.PI) / 180;
    return [24 + side * (3.4 + Math.sin(angle) * 11), 36.4 + down + up + Math.cos(angle) * 11];
  };
  const drawPaw = (side: -1 | 1) => {
    const raise = pose.paws[side < 0 ? 0 : 1];
    if (pose.prop === 'laptop') return;
    if (raise === 0 && !air) {
      const x = 24 + side * 2.6;
      art.part(union(rect(x - 2, 36 + down, x + 2, 48), ellipse(24 + side * 3.1, 47.8, 3, 2)), (_, y) => coat.leg(side, 49.8 - y), { seam: true });
      return;
    }
    const paw = raisedPaw(side);
    const shoulder: Point = [24 + side * 4, 36 + down + up];
    const reach = Math.hypot(paw[0] - shoulder[0], paw[1] - shoulder[1]);
    art.part(union(stroke([shoulder, paw], 2.1), ellipse(paw[0], paw[1], 2.9, 2.7)), (x, y) => coat.leg(side, reach + 2.8 - Math.hypot(x - shoulder[0], y - shoulder[1])), { seam: true });
    if (raise > 0.7 && !pose.prop) art.stamp(paw[0], paw[1], ['PP', 'PP'], { P: blend(PINK, coat.leg(side, 1), 0.2) });
  };
  const high = (side: -1 | 1) => pose.paws[side < 0 ? 0 : 1] > 0.4;
  for (const side of paws) if (!high(side)) drawPaw(side);

  const neckY = 30.4 + down + up + pose.nod[1] * 0.5;
  drawNeckwear(art, recipe, { path: [[16.6, neckY - 1.4], [24, neckY + 1.8], [31.4, neckY - 1.4]], front: [24, neckY + 0.8] }, body);

  const tilt = (pose.tilt * Math.PI) / 180;
  const head = new Frame(24 + pose.nod[0] + Math.sin(tilt) * 8, 20.5 + down + up + pose.nod[1], pose.tilt);
  drawFace(stage, head, { look: pose.look, pupil: pose.pupil, eyes: pose.eyes, ears: pose.ears });
  if (pose.tear !== undefined) for (const side of paws) drawTear(art, head.out(side * 8 + pose.look[0], 3.4 + pose.look[1]), pose.tear * (side < 0 ? 1 : 0.6), side);

  if (pose.prop === 'laptop') drawTyping(stage, pose, [3, 2.6], 46.4);
  for (const side of paws) if (high(side)) drawPaw(side);
  if (pose.prop === 'lens') drawLens(art, head.out(-6.5 + pose.look[0], 0.6 + pose.look[1]), raisedPaw(-1));
}

export const cat = { sit, walk: (stage: Stage, pose: WalkPose) => drawWalk(stage, pose, WALK) };
