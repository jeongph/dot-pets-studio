import { around, drawTyping, FLOOR, fringe, keepIn, WIDTHS, type Stage } from './body.ts';
import { blend, brightness, INK, lineOn, shade } from './color.ts';
import { drawBlush, drawRoundEye, drawTear, NOSE_PINK, PINK } from './face.ts';
import { drawBow, drawGlasses, drawLens, drawNeckwear } from './gear.ts';
import type { Eyes, SitPose, WalkPose } from './poses.ts';
import { ellipse, Frame, rect, stroke, turned, union, type Point, type Shape } from './shapes.ts';

/**
 * 토끼. 볼이 통통한 작은 얼굴에 긴 귀, 바깥쪽에 붙은 까만 눈, 앞니.
 * 목 없이 둥글게 웅크리고, 큰 뒷발로 땅을 차서 깡충 뛴다. 걷지 않는다.
 */

interface Face {
  look: Point;
  eyes: Eyes;
  /** 왼쪽 귀와 오른쪽 귀가 누운 정도 */
  ears: Point;
}

/** 귀 하나. side는 화면에서 본 쪽이라, 뒤에서 볼 때는 반대쪽 귀의 색을 쓴다. */
function drawEar({ art, coat, recipe }: Stage, head: Frame, side: -1 | 1, { look, ears }: Pick<Face, 'look' | 'ears'>, behind = false): void {
  const color = coat.ear(behind ? -side : side);
  const [dx, dy] = [-look[0] * 0.3, -look[1] * 0.3];
  const flat = ears[side < 0 ? 0 : 1];
  if (recipe.ears === 'down') {
    const swing = flat * 1.4;
    const path: Point[] = [[5.6, -7.6 + swing], [13, -9 + swing], [13.2 - swing * 0.5, 6 + swing]].map(([x, y]): Point => [x! * side + dx, y! + dy]);
    const [ex, ey] = path[2]!;
    const fluff = fringe(recipe.coat, ex, ey, 3, 3, recipe.coat === 'curly' ? [90, 150, 210, 270] : [140, 180, 220], 0.8);
    art.part(head.place(union(stroke(path, 2.7, 3.9), ...fluff)), color, { seam: shade(color), rim: true });
    return;
  }
  const lean = 10 + flat * 72;
  const pivot: Point = [side * 4.4 + dx, -5.6 + dy];
  const at = (length: number) => turned([[pivot[0], pivot[1] - length]], pivot, side * lean)[0]!;
  const [cx, cy] = at(7);
  const tip = recipe.coat === 'short' ? [] : fringe(recipe.coat, ...at(12), 2.2, 2.2, recipe.coat === 'curly' ? [270, 330, 30, 90] : [100, 260], 0.7);
  art.part(head.place(union(ellipse(cx, cy, 3.4, 8.8, { turn: side * lean }), ...tip)), color, { seam: shade(color) });
  if (behind) return;
  const [ix, iy] = at(7.4);
  art.part(head.place(ellipse(ix, iy, 1.6, 6.4, { turn: side * lean })), blend(PINK, color, brightness(color) < 0.4 ? 0.4 : 0.1));
}

const isLight = ({ coat }: Stage, x: number, y: number) => coat.lightFace && (x / 5.6) ** 2 + ((y - 4.6) / 4) ** 2 <= 1;

function headShape({ recipe }: Stage): Shape {
  const cheek = recipe.build === 'chubby' ? 5.6 : 5;
  const mane = recipe.coat === 'long' ? fringe('long', 0, 2, 10.6, 7, [70, 95, 120, 240, 265, 290], 1.2) : fringe(recipe.coat, 0, 0.6, 10, 7.8, around('curly', 15));
  return union(ellipse(0, 0, 10.6, 8.8), ellipse(-6.6, 3.2, cheek, 4.6), ellipse(6.6, 3.2, cheek, 4.6), ...mane);
}

function drawFace(stage: Stage, head: Frame, face: Face): void {
  const { art, coat, recipe } = stage;
  const [lx, ly] = face.look;
  const upright = recipe.ears === 'up';
  const drawEars = () => ([-1, 1] as const).forEach((side) => drawEar(stage, head, side, face));
  if (upright) drawEars();
  const color = (x: number, y: number) => (isLight(stage, x - lx, y - ly) ? coat.light : coat.head(x - lx, y - ly));
  const shape = head.place(headShape(stage));
  art.part(shape, head.paint(color), { seam: true, rim: true });
  if (recipe.coat === 'long') {
    const tuft = coat.head(0, -8);
    art.part(head.place(union(ellipse(lx * 0.3, -7.4, 4.4, 2.4), ...fringe('long', lx * 0.3, -7.4, 3.6, 2, [130, 180, 230]))), blend(tuft, '#ffffff', 0.18), { seam: shade(tuft) });
  }
  // 늘어진 귀가 볼을 덮으므로 홍조를 먼저 칠한다.
  for (const side of [-1, 1]) drawBlush(art, head.out(side * 9.4 + lx * 0.8, 3.5 + ly), 3, shape);
  if (!upright) drawEars();

  // 이마가 좁아 고개를 들 때 눈이 머리 밖으로 나가지 않게 덜 올린다.
  const eyeY = -0.9 + (ly < 0 ? ly * 0.75 : ly);
  const eyes = ([-1, 1] as const).map((side): Point => head.out(side * 6.9 + lx * (side * lx > 0 ? 0.45 : 1), eyeY));
  eyes.forEach((at, index) => {
    const side = index === 0 ? -1 : 1;
    drawRoundEye(art, at, { state: face.eyes, iris: recipe.eyes, around: color(side * 6.9 + lx, eyeY), side, narrow: side * lx > 3.2 });
  });
  const line = lineOn(color(lx, 4 + ly));
  const nose = recipe.nose === 'pink' ? NOSE_PINK : INK;
  const rows = face.eyes === 'shut' ? ['..NN..', '..MM..', '.M..M.'] : ['..NN..', 'M.MM.M', '.MTTM.', '..TT..'];
  art.stamp(...head.out(lx * 1.15, (face.eyes === 'shut' ? 3.2 : 3.6) + ly), rows, { N: nose, M: line, T: '#ffffff' });
  drawGlasses(stage, eyes, 8);
  // 고개를 들면 눈이 올라오므로 리본도 비켜 준다.
  drawBow(art, recipe, head.out(coat.sign * 6.6 - lx * 0.3, -7.6 - Math.abs(ly) * 0.6));
}

function drawProfile(stage: Stage, head: Frame, ears: number): void {
  const { art, coat, recipe } = stage;
  const near = coat.ear(-1);
  const farColor = shade(coat.ear(1));
  // 리본은 한쪽 귀에만 달려 있어, 그 귀가 먼 쪽이면 머리 뒤로 조금만 보인다.
  const bowBehind = coat.sign > 0;
  if (recipe.ears === 'up') {
    const ear = (pivot: Point, lean: number, rx: number, ry: number, length: number) => {
      const [x, y] = turned([[pivot[0], pivot[1] - length]], pivot, lean)[0]!;
      return head.place(ellipse(x, y, rx, ry, { turn: lean }));
    };
    const lean = -14 - ears * 52;
    art.part(ear([-3, -4.6], lean - 13, 2.9, 8.2, 6.8), farColor);
    if (bowBehind) drawBow(art, recipe, head.out(-5, -8));
    art.part(ear([-0.8, -5.2], lean, 3.1, 8.6, 7), near, { seam: shade(near) });
    art.part(ear([-0.4, -5.2], lean, 1.3, 6, 7.2), blend(PINK, near, brightness(near) < 0.4 ? 0.4 : 0.1));
  } else if (bowBehind) drawBow(art, recipe, head.out(-2.4, -8));
  const paint = (x: number, y: number) => (coat.lightFace && ((x - 6.4) / 4.8) ** 2 + ((y - 3.8) / 3.6) ** 2 <= 1 ? coat.light : coat.head(-(9.6 - x), y));
  const fluff = recipe.coat === 'long' ? fringe('long', -0.6, 1.2, 7.4, 6.2, [195, 220, 245, 268], 1.2) : fringe(recipe.coat, -0.6, 0, 6.8, 6.2, [170, 205, 240, 275, 310, 345, 20]);
  art.part(head.place(union(ellipse(0, 0, 7.8, 7.2), ellipse(4, 2.4, 5, 4), ...fluff)), head.paint(paint), { seam: true, rim: true });
  if (recipe.ears === 'down') {
    const path: Point[] = [[-2.2, -6.4], [-6.6 - ears * 3, -5.2], [-6 - ears * 5, 6 - ears * 3]];
    art.part(head.place(stroke(path, 2.6, 3.7)), near, { seam: shade(near), rim: true });
  }
  const eye = head.out(1.8, -0.6);
  drawRoundEye(art, eye, { state: 'open', iris: recipe.eyes, around: paint(1.8, -0.6), side: 1 });
  art.stamp(...head.out(8.6, 1.6), ['NN', 'N.'], { N: recipe.nose === 'pink' ? NOSE_PINK : INK });
  art.stamp(...head.out(6.6, 4.1), ['MM'], { M: lineOn(paint(6.6, 4)) });
  art.stamp(...head.out(3.2, 3.7), ['PPP'], { P: blend(paint(3.2, 3.7), PINK, 0.5) });
  drawGlasses(stage, [eye], 8, head.out(-6, -1.4));
  if (!bowBehind) drawBow(art, recipe, head.out(-1.6, -6.4));
}

function drawBehind(stage: Stage, head: Frame, turn: number, ears: number): void {
  const { art, coat, recipe } = stage;
  if (turn > 0) art.part(head.place(ellipse(9.6, 3.2, 3.6, 3.2)), coat.lightFace ? coat.light : coat.head(-1, 6), { rim: true });
  const drawEars = () => ([-1, 1] as const).forEach((side) => drawEar(stage, head, side, { look: [-turn, 0], ears: [ears, ears] }, true));
  if (recipe.ears === 'up') drawEars();
  art.part(head.place(headShape(stage)), head.paint((x, y) => coat.head(-x, y, true)), { seam: true, rim: true });
  if (recipe.ears === 'down') drawEars();
  drawBow(art, recipe, head.out(-coat.sign * 6, -7.6));
}

/** 솜뭉치 꼬리. 엉덩이에 묻히지 않게 털보다 밝다. */
function drawPuff({ art, coat, recipe }: Stage, at: Point, seam = false): void {
  const color = blend(coat.tail(1), '#ffffff', 0.5);
  const big = recipe.tail === 'fluffy';
  const size = big ? 4.6 : 3;
  const [x, y] = keepIn(at, big ? 5.2 : size);
  art.part(union(ellipse(x, y, size, size), ...(big ? fringe('curly', x, y, 3.4, 3.4, [20, 80, 140, 200, 260, 320], 0.75) : [])), color, { rim: true, seam });
}

const bodyFluff = (stage: Stage, x: number, y: number, rx: number, ry: number) =>
  fringe(stage.recipe.coat, x, y, rx, ry, stage.recipe.coat === 'curly' ? around('curly', 15) : [82, 112, 248, 278]);

/** 가슴은 털보다 조금 밝다. 무늬가 가슴을 지나가면 그대로 이어진다. */
const chestPaint = ({ coat }: Stage, middle: number) => (x: number, y: number) =>
  coat.lightBelly ? coat.light : blend(coat.body(x - 24, y - middle, 'front'), '#ffffff', brightness(coat.fur) > 0.9 ? 0 : 0.14);

function sit(stage: Stage, pose: SitPose): void {
  const { art, coat, recipe } = stage;
  const width = WIDTHS[recipe.build];
  const up = -pose.lift;
  const air = pose.lift > 0;
  const down = pose.crouch;
  const sides = [-1, 1] as const;

  drawPuff(stage, [24 + (air ? 9.6 * width + 1.4 : 13.4 * (width * 0.6 + 0.4)) + pose.wag * 0.6, 43.2 + up]);
  const middle = 40 + down / 2 + up;
  const height = 8.8 - down / 2;
  const [rx, haunch] = air ? [9.6 * width, 5] : [11 * width, 8.4 * width];
  const haunches = air ? [] : [-haunch, haunch].map((dx) => ellipse(24 + dx, 43, 5.6, 6 - down * 0.4));
  const body = union(ellipse(24, middle, rx, height, { power: 2.2 }), ...haunches, ...bodyFluff(stage, 24, middle, rx * 0.95, height * 0.9));
  art.part(body, (x, y) => coat.body((x - 24) / width, y - 37 - up, 'front'), { rim: true });
  const ruff = recipe.coat === 'long' ? fringe('long', 24, 37 + up, 6, 5, [130, 160, 200, 230]) : [];
  art.part(union(ellipse(24, 37.6 + down / 2 + up, 6.4 * width, 5.4), ...ruff), chestPaint(stage, middle - 3));

  // 뒷발은 앉으면 옆으로 넓게 보이고, 뛰어오르면 아래로 길게 늘어진다.
  for (const side of sides) {
    const foot = air ? ellipse(24 + side * 6.4, 46.4 + up, 2.6, 3.8, { power: 3 }) : ellipse(24 + side * 9.8 * (width * 0.5 + 0.5), 48.2, 4.6, 2);
    art.part(foot, (_, y) => coat.leg(side, 50 + up - y), { seam: true });
    if (air) art.stamp(24 + side * 6.4, 47.8 + up, ['PP', 'PP'], { P: blend(PINK, coat.leg(side, 1), 0.3) });
  }

  const shoulderOf = (side: -1 | 1): Point => [24 + side * 4.2, 39.6 + down + up];
  /** 든 앞발의 자리. 어깨를 가운데로 돌며 올라간다. */
  const raisedPaw = (side: -1 | 1): Point => {
    const angle = (pose.paws[side < 0 ? 0 : 1] * 128 * Math.PI) / 180;
    const [x, y] = shoulderOf(side);
    return [x + side * Math.sin(angle) * 9.4, Math.min(FLOOR - 2.6, y + Math.cos(angle) * 8.6)];
  };
  const drawPaw = (side: -1 | 1) => {
    if (pose.prop === 'laptop') return;
    const raise = pose.paws[side < 0 ? 0 : 1];
    if (raise === 0 && !air) {
      const x = 24 + side * 2.5;
      art.part(union(rect(x - 2, 40 + down * 0.6, x + 2, 48), ellipse(24 + side * 2.7, 48, 2.7, 2)), (_, y) => coat.leg(side, 50 - y), { seam: true });
      return;
    }
    const [shoulder, paw] = [shoulderOf(side), raisedPaw(side)];
    const reach = Math.hypot(paw[0] - shoulder[0], paw[1] - shoulder[1]);
    art.part(union(stroke([shoulder, paw], 2.1), ellipse(paw[0], paw[1], 2.7, 2.6)), (x, y) => coat.leg(side, reach + 2.6 - Math.hypot(x - shoulder[0], y - shoulder[1])), { seam: true });
  };
  const high = (side: -1 | 1) => pose.paws[side < 0 ? 0 : 1] > 0.4;
  for (const side of sides) if (!high(side)) drawPaw(side);

  const neckY = 34 + down + up + pose.nod[1] * 0.5;
  drawNeckwear(art, recipe, { path: [[14.4, neckY - 1.6], [24, neckY + 2.4], [33.6, neckY - 1.6]], front: [24, neckY + 1.2] }, body);

  const tilt = (pose.tilt * Math.PI) / 180;
  const head = new Frame(24 + pose.nod[0] + Math.sin(tilt) * 7, 25 + down * 0.8 + up + pose.nod[1], pose.tilt);
  // 쉴 때는 한쪽 귀만 까딱인다.
  const ears: Point = pose.ears > 0 && pose.ears < 0.3 && !air ? [pose.ears * 2.2, 0] : [pose.ears, pose.ears];
  drawFace(stage, head, { look: pose.look, eyes: pose.eyes, ears });
  if (pose.tear !== undefined) for (const side of sides) drawTear(art, head.out(side * 8.2 + pose.look[0], 2 + pose.look[1]), pose.tear * (side < 0 ? 1 : 0.6), side);

  if (pose.prop === 'laptop') drawTyping(stage, pose, [2.8, 2.5], 46.4);
  for (const side of sides) if (high(side)) drawPaw(side);
  if (pose.prop === 'lens') drawLens(art, head.out(-6.9 + pose.look[0], -0.9 + pose.look[1]), raisedPaw(-1));
}

// ---- 깡충 뛰기 ----

/** 웅크리고, 땅을 차고, 떠 있다가, 앞발로 내려앉는다. */
const HOPS = [
  { lift: 0, ears: 0 },
  { lift: 3, ears: 0.42 },
  { lift: 4, ears: 0.62 },
  { lift: 1, ears: 0.26 },
] as const;

function hopSide(stage: Stage, step: number): void {
  const { art, coat, recipe } = stage;
  const width = WIDTHS[recipe.build] * 0.5 + 0.5;
  const { lift, ears } = HOPS[step]!;
  const y = (value: number) => value - lift;
  const leg = (shape: Shape, side: number, bottom: number, far = false) =>
    art.part(shape, (_, py) => (far ? shade(coat.leg(side, bottom - py)) : coat.leg(side, bottom - py)), { seam: true });

  drawPuff(stage, recipe.tail === 'fluffy' ? [6.4, y(34.6)] : [6, y(38)]);
  const reach: Point[][] = [
    [[30, 41], [31.4, 45], [32, 48]],
    [[30, 38], [34, 41], [37.6, 41.4]],
    [[30, 37], [35, 41], [37, 44]],
    [[30, 40], [33, 45], [34, 48.2]],
  ];
  const fore = reach[step]!;
  leg(stroke(fore.map(([px, py]): Point => [px - 2.6, py - 0.6]), 1.9), 1, fore[2]![1] + 2, true);
  const [mx, my] = [20, y(37)];
  const angles = recipe.coat === 'curly' ? [150, 180, 215, 250, 285, 320, 350, 20] : [150, 185, 225, 260];
  const trunk = union(
    ellipse(17.4, my, 11.4, 9.4 * width, { power: 2.1 }),
    ellipse(26, my - 0.4, 8, 7.4 * width),
    ...fringe(recipe.coat, 17.4, my, 10.6, 8.6 * width, angles),
  );
  art.part(trunk, (px, py) => coat.body(px - mx, py - my - 1, 'side'), { rim: true });
  leg(stroke(fore, 2.1, 1.9), -1, fore[2]![1] + 2);
  art.part(ellipse(13.6, y(40.2), 7.4, 6.6 * width), (px, py) => coat.body(px - mx, Math.min(3, py - my - 1), 'side'), { seam: true, rim: true });
  const feet = [ellipse(15, 48.2, 6.8, 2), ellipse(8.6, 45.8, 6.2, 2, { turn: -26 }), ellipse(10.6, 44.6, 6, 2, { turn: -14 }), ellipse(18.6, 47.6, 6.4, 2, { turn: 8 })];
  leg(feet[step]!, -1, 50);
  drawNeckwear(art, recipe, { path: [[25.4, y(30)], [29, y(34.4)], [36, y(34)]], front: [34, y(34.6)] }, trunk);
  drawProfile(stage, new Frame(34.4, y(26.4)), ears);
}

function hopFront(stage: Stage, step: number, aside: boolean): void {
  const { art, coat, recipe } = stage;
  const width = WIDTHS[recipe.build];
  const { lift, ears } = HOPS[step]!;
  const y = (value: number) => value - lift;
  const air = lift > 2;
  const [bx, hx] = aside ? [20, 28.4] : [24, 24];
  if (aside) drawPuff(stage, [7.4, y(39)]);
  const rx = (aside ? 11.6 : 10.8) * (aside ? width * 0.5 + 0.5 : width);
  // 땅을 딛고 있으면 엉덩이가 발까지 내려온다.
  const rump = aside ? [ellipse(27.6, y(39), 7, 7)] : air ? [] : [-1, 1].map((side) => ellipse(24 + side * 7.4 * width, 43.4, 4.6, 4.4));
  const body = union(ellipse(bx, y(38.6), rx, 8.8), ...rump, ...bodyFluff(stage, bx, y(38.6), rx * 0.94, 8));
  for (const side of [-1, 1] as const) {
    if (aside && side > 0) continue;
    const [fx, fy] = aside ? [12.6, 47.6] : [24 + side * (air ? 6.2 : 8.6) * width, 47.4];
    art.part(ellipse(fx, air ? y(aside ? 48.6 : 47) : fy, aside ? 5.6 : 4, air ? 2.6 : 2.1), (_, py) => coat.leg(side, 50 - py), { seam: true });
  }
  art.part(body, (px, py) => (aside ? coat.body((px - 23) * 1.2, py - y(38), 'front-side') : coat.body((px - 24) / width, py - y(37), 'front')), { rim: true, seam: true });
  if (!aside) art.part(ellipse(24, y(38), 5.4, 5), chestPaint(stage, y(37)));
  const tuck = [0, 3.4, 2, 0][step]!;
  for (const side of [-1, 1] as const) {
    const [px, py] = [(aside ? 28.4 : 24) + side * (aside ? 3 : 2.7) + (aside ? tuck * 0.6 : 0), Math.min(47.4, y(47.4) + (step === 3 ? 1 : 0)) - tuck];
    art.part(union(stroke([[px - (aside ? 0.6 : 0), y(40)], [px, py]], 2), ellipse(px, py, 2.7, 2)), (_, at) => coat.leg(side, py + 2 - at), { seam: true });
  }
  const neck = y(aside ? 33.4 : 33.6);
  drawNeckwear(art, recipe, { path: [[hx - 9.6, neck - 1], [hx, neck + 2.6], [hx + (aside ? 6.4 : 9.6), neck - 1]], front: [hx + (aside ? 1.4 : 0), neck + 1.4] }, body);
  drawFace(stage, new Frame(hx, y(25)), { look: aside ? [3.8, 0.6] : [0, 0.8], eyes: 'open', ears: [ears, ears] });
}

function hopBack(stage: Stage, step: number, aside: boolean): void {
  const { art, coat, recipe } = stage;
  const width = WIDTHS[recipe.build];
  const { lift, ears } = HOPS[step]!;
  const y = (value: number) => value - lift;
  const air = lift > 2;
  const [bx, hx] = aside ? [20.4, 27.6] : [24, 24];
  drawBehind(stage, new Frame(hx, y(24.6)), aside ? 2 : 0, ears);
  const rx = (aside ? 12 : 11.4) * (aside ? width * 0.5 + 0.5 : width);
  const body = union(ellipse(bx, y(38.4), rx, 9.6, { power: 2.1 }), ...(aside ? [ellipse(28, y(36.4), 7.4, 7)] : []), ...bodyFluff(stage, bx, y(38.4), rx * 0.94, 8.8));
  art.part(body, (px, py) => (aside ? coat.body((px - 23) * 1.2, py - y(38), 'back-side') : coat.body((px - 24) / width, py - y(37), 'back')), { rim: true, seam: true });
  const neck = y(aside ? 31 : 30.4);
  drawNeckwear(art, recipe, { path: [[hx - 8.6, neck], [hx, neck + 1.6], [hx + 8.6, neck]], front: [0, 0], hidden: true }, body);
  // 땅을 차고 오르면 발바닥이 보인다.
  for (const side of [-1, 1] as const) {
    const fx = (aside ? 19 : 24) + side * (aside ? 5 : 6.6);
    const fy = air ? y(48.2) : 47.6 - (aside && side > 0 ? 0.8 : 0);
    art.part(ellipse(fx, fy, air ? 2.8 : 4, air ? 3.4 : 2.1, { power: air ? 3 : 2 }), (_, py) => coat.leg(-side, fy + 2.2 - py), { seam: true });
    if (air) art.stamp(fx, fy + 0.6, ['PP', 'PP'], { P: blend(PINK, coat.leg(-side, 1), 0.25) });
  }
  drawPuff(stage, [aside ? 12.6 : 24, y(aside ? 40 : 41.4)], true);
}

function hop(stage: Stage, { view, step }: WalkPose): void {
  if (view === 'side') hopSide(stage, step);
  else if (view === 'front' || view === 'front-side') hopFront(stage, step, view === 'front-side');
  else hopBack(stage, step, view === 'back-side');
}

export const rabbit = { sit, walk: hop };
