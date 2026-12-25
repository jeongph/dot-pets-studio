import type { DrawInput } from '../../src/studio/draw-api.ts';
import type { PixelPen } from '../../src/studio/pixel-pen.ts';

/**
 * 똑이: 통나무를 두드리는 초록 딱따구리.
 * 48×52칸에 그리고 4배로 키운다. 머리를 구로 보고 부리, 눈, 볏의 위치를 계산하므로
 * 시선 16방향과 이동 8방향이 같은 규칙으로 나온다.
 */

const COLOR = {
  outline: '#2b2140',
  plumage: '#23a58a',
  plumageLight: '#4cc9a4',
  plumageDark: '#157a70',
  cream: '#fff0d2',
  creamDark: '#efd3a4',
  crest: '#f0503f',
  crestDark: '#bf2f3d',
  beak: '#ffb52e',
  beakDark: '#df8420',
  foot: '#ee8a35',
  eye: '#2b2140',
  white: '#ffffff',
  wood: '#a9693c',
  woodDark: '#7c4629',
  woodCut: '#f1cb8e',
  tear: '#6cc6f2',
  glass: '#d5f0fa',
  rim: '#7d8fb3',
} as const;

const CENTER_X = 24;
const GROUND_Y = 48;

type Vec3 = readonly [number, number, number];
type Eyes = 'open' | 'blink' | 'happy' | 'dizzy';
/** 날개가 몸에서 뻗는 방향. 0은 아래, 90은 바깥쪽 옆, 180은 위 */
interface Wings {
  left: number;
  right: number;
}

interface Pose {
  /** 머리가 향하는 방향. x는 오른쪽, y는 아래, z는 보는 사람 쪽 */
  face: Vec3;
  /** 몸이 향하는 방향. 꼬리와 배의 위치를 정한다. */
  body: Vec3;
  /** 고개를 옆으로 기울인 각도(도) */
  roll?: number;
  eyes?: Eyes;
  /** 눈동자만 따로 움직이는 칸 수 */
  pupil?: readonly [number, number];
  /** 부리 길이. 보는 사람 쪽을 볼 때는 짧게 보인다. */
  beak?: number;
  head?: readonly [number, number];
  /** 몸 전체를 옮기는 칸 수. 위가 음수 */
  lift?: number;
  /** 양수면 납작해진다. */
  squash?: number;
  wings?: Wings;
  /** 발마다 [가로 이동, 들어 올린 높이] */
  feet?: readonly [readonly [number, number], readonly [number, number]];
  /** 볏이 처진 정도. 1이면 완전히 눕는다. */
  droop?: number;
  log?: boolean;
  /** 옆모습. 눈을 부리에서 떨어뜨려 또렷하게 보인다. */
  profile?: boolean;
  /** 돋보기를 들어 한쪽 눈에 댄다. */
  lens?: boolean;
  tear?: number;
}

const rad = (degrees: number) => (degrees * Math.PI) / 180;

function normalize([x, y, z]: Vec3): Vec3 {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

const mix = (...parts: ReadonlyArray<readonly [Vec3, number]>): Vec3 =>
  normalize([
    parts.reduce((sum, [v, k]) => sum + v[0] * k, 0),
    parts.reduce((sum, [v, k]) => sum + v[1] * k, 0),
    parts.reduce((sum, [v, k]) => sum + v[2] * k, 0),
  ]);

/** 얼굴 방향에 맞춘 좌표축. up은 정수리, right는 화면에서 본 오른쪽이다. */
function headAxes(face: Vec3, roll: number) {
  const f = normalize(face);
  const tilt = rad(roll);
  const world: Vec3 = [Math.sin(tilt), -Math.cos(tilt), 0];
  const dot = world[0] * f[0] + world[1] * f[1] + world[2] * f[2];
  const up = normalize([world[0] - f[0] * dot, world[1] - f[1] * dot, world[2] - f[2] * dot]);
  return { f, up, right: cross(f, up) };
}

function drawTail(pen: PixelPen, pose: Pose, cy: number): void {
  const [bx, , bz] = normalize(pose.body);
  const behind = bz >= 0;
  const x = CENTER_X - bx * 9;
  const y = cy + 3;
  const tipX = CENTER_X - bx * 18;
  const tipY = behind ? y + 3 - Math.abs(bx) * 5 : y + 5;
  if (behind && Math.abs(bx) < 0.2) return;
  pen.sprite(
    (p) => {
      p.line(x, y, tipX, tipY, 6, COLOR.plumageDark);
      p.line(x, y, tipX, tipY, 2, COLOR.plumage);
    },
    { outline: COLOR.outline },
  );
}

function drawFeet(pen: PixelPen, pose: Pose): void {
  const [bx] = normalize(pose.body);
  const spread = 5 - Math.abs(bx) * 2.5;
  const feet = pose.feet ?? [[0, 0], [0, 0]];
  const airborne = Math.min(0, pose.lift ?? 0);
  feet.forEach(([dx, lift], i) => {
    const x = CENTER_X + (i === 0 ? -spread : spread) + dx;
    const y = GROUND_Y - lift + airborne;
    pen.sprite(
      (p) => {
        p.rect(x - 1, y - 4, 2, 3, COLOR.foot);
        p.rect(x - 2 + Math.sign(Math.round(bx * 2)), y - 1, 5, 2, COLOR.foot);
      },
      { outline: COLOR.outline },
    );
  });
}

function drawBody(pen: PixelPen, pose: Pose, cy: number, ry: number): void {
  const [bx, , bz] = normalize(pose.body);
  const rx = 10.5 - Math.abs(bx) * 0.5 + (pose.squash ?? 0) * 0.5;
  pen.sprite(
    (p) => {
      p.ellipse(CENTER_X, cy, rx, ry, COLOR.plumage);
      p.ellipse(CENTER_X, cy + ry * 0.55, rx * 0.8, ry * 0.42, COLOR.plumageDark);
      if (bz > -0.3) {
        const width = 7 * Math.max(0.45, Math.abs(bz));
        p.ellipse(CENTER_X + bx * 5, cy + 1.5, width, ry * 0.78, COLOR.cream);
        p.ellipse(CENTER_X + bx * 5, cy + ry * 0.62, width * 0.7, ry * 0.22, COLOR.creamDark);
      }
    },
    { outline: COLOR.outline },
  );
}

function drawWing(pen: PixelPen, pose: Pose, side: -1 | 1, cy: number): void {
  const [bx] = normalize(pose.body);
  const angle = rad(side < 0 ? (pose.wings?.left ?? 12) : (pose.wings?.right ?? 12));
  const x = CENTER_X + side * 9 * (1 - Math.abs(bx) * 0.75) - bx * 2;
  const y = cy - 2;
  const length = 9;
  const tipX = x + side * Math.sin(angle) * length;
  const tipY = y + Math.cos(angle) * length;
  pen.sprite(
    (p) => {
      p.line(x, y, tipX, tipY, 6, COLOR.plumageDark);
      p.line(x, y - 0.5, x + (tipX - x) * 0.55, y - 0.5 + (tipY - y) * 0.55, 4, COLOR.plumageLight);
    },
    { outline: COLOR.outline },
  );
}

function drawHead(pen: PixelPen, pose: Pose, cx: number, cy: number): void {
  const RX = 12;
  const RY = 10.5;
  const { f, up, right } = headAxes(pose.face, pose.roll ?? 0);
  // 고개를 젖히면 볏이 머리 뒤로 숨어 버린다. 어느 방향에서도 같은 새로 보이도록 볏은 조금만 젖힌다.
  const crestAxes = f[2] < 0 ? { f, up, right } : headAxes([f[0], Math.max(f[1], -0.1), f[2]], pose.roll ?? 0);
  const eyes = pose.eyes ?? 'open';
  const droop = pose.droop ?? 0;
  const project = (v: Vec3, radius = 1): readonly [number, number] => [cx + v[0] * RX * radius, cy + v[1] * RY * radius];

  const crest = () =>
    pen.sprite(
      (p) => {
        const { up, right } = crestAxes;
        const back = crestAxes.f.map((value) => -value) as unknown as Vec3;
        // [뒤로 눕는 정도, 옆으로 벌어지는 정도, 길이]
        const spikes: ReadonlyArray<readonly [number, number, number]> = [
          [0.5, -0.5, 1.58],
          [0.5, 0.5, 1.58],
          [1.25, 0, 1.78],
          [0.12, 0, 1.76],
        ];
        for (const [lean, side, reach] of spikes) {
          const root = project(mix([up, 1], [back, lean * 0.45 + droop * 0.6], [right, side * 0.4]), 0.86);
          const tip = project(
            mix([up, 1 - droop * 0.6], [back, lean + droop * 1.1], [right, side * (1 + droop)]),
            reach - droop * 0.12,
          );
          const length = Math.hypot(tip[0] - root[0], tip[1] - root[1]) || 1;
          const nx = (-(tip[1] - root[1]) / length) * 4.2;
          const ny = ((tip[0] - root[0]) / length) * 4.2;
          p.polygon([[root[0] + nx, root[1] + ny], [root[0] - nx, root[1] - ny], [tip[0], tip[1]]], COLOR.crest);
          p.line(root[0], root[1], root[0] + (tip[0] - root[0]) * 0.55, root[1] + (tip[1] - root[1]) * 0.55, 1.6, COLOR.crestDark);
        }
      },
      { outline: COLOR.outline },
    );

  const beak = () => {
    const length = pose.beak ?? 9.5;
    const base = project(f, 0.72);
    const flat = Math.hypot(f[0], f[1]);
    if (flat < 0.35) {
      // 보는 사람 쪽을 볼 때는 짧은 마름모로 보인다.
      const [x, y] = project(mix([f, 1], [up, -0.34]), 0.95);
      pen.sprite(
        (p) => {
          p.polygon([[x - 3.5, y - 1], [x + 3.5, y - 1], [x + 0.5, y + 4.5], [x - 0.5, y + 4.5]], COLOR.beak);
          p.polygon([[x - 2, y + 1], [x + 2, y + 1], [x, y + 4.5]], COLOR.beakDark);
        },
        { outline: COLOR.outline },
      );
      return;
    }
    const ux = f[0] / flat;
    const uy = f[1] / flat;
    const reach = length * Math.min(1, 0.35 + flat * 0.75);
    const half = 3.4;
    const tipX = base[0] + ux * (RX * 0.28 + reach);
    const tipY = base[1] + uy * (RY * 0.28 + reach);
    pen.sprite(
      (p) => {
        p.polygon(
          [
            [base[0] - uy * half, base[1] + ux * half],
            [base[0] + uy * half, base[1] - ux * half],
            [tipX + uy * 0.7, tipY - ux * 0.7],
            [tipX - uy * 0.7, tipY + ux * 0.7],
          ],
          COLOR.beak,
        );
        // 아랫부리는 언제나 화면 아래쪽에 둔다.
        const lower = ux >= 0 ? 1 : -1;
        p.polygon(
          [[base[0], base[1]], [base[0] - uy * half * lower, base[1] + ux * half * lower], [tipX, tipY]],
          COLOR.beakDark,
        );
      },
      { outline: COLOR.outline },
    );
  };

  const eye = (side: -1 | 1) => {
    // 위를 볼수록 눈을 덜 올려 머리 밖으로 나가지 않게 한다.
    const raise = pose.profile ? 0.42 : 0.3 + 0.4 * Math.min(0, f[1]);
    const v = mix([f, 1], [right, side * (pose.profile ? 1.15 : 0.66)], [up, raise]);
    // 옆으로 돌아가 거의 안 보이는 눈은 점 몇 개로만 남으므로 그리지 않는다.
    if (v[2] < 0.2) return;
    // 칸에 맞춘 뒤 그려야 두 눈의 모양이 같고 프레임마다 흔들리지 않는다.
    const snap = (value: number, center: number) => center + Math.sign(value - center) * Math.round(Math.abs(value - center));
    const at = project(v, 0.86);
    const x = snap(at[0], cx);
    const y = Math.round(at[1]);
    // 구의 옆으로 갈수록 좁게, 위아래로 갈수록 낮게 보인다.
    const width = 3.2 * Math.sqrt(1 - v[0] ** 2);
    const height = 4 * Math.sqrt(1 - v[1] ** 2);
    if (eyes === 'blink') {
      pen.rect(x - 3, y, 6, 1, COLOR.eye);
      return;
    }
    if (eyes === 'happy') {
      pen.rect(x - 1, y - 1, 2, 1, COLOR.eye);
      pen.rect(x - 2, y, 1, 2, COLOR.eye);
      pen.rect(x + 1, y, 1, 2, COLOR.eye);
      return;
    }
    if (eyes === 'dizzy') {
      pen.line(x - 2, y - 2, x + 2, y + 2, 1.4, COLOR.eye);
      pen.line(x - 2, y + 2, x + 2, y - 2, 1.4, COLOR.eye);
      return;
    }
    const [px, py] = pose.pupil ?? [Math.round(f[0] * 1.1), Math.round(f[1] * 1.1)];
    const onHead = (dx: number, dy: number) => ((dx - cx) / (RX - 0.5)) ** 2 + ((dy - cy) / (RY - 0.5)) ** 2 <= 1;
    const oval = (ox: number, oy: number, rx: number, ry: number, color: string) =>
      pen.fill(color, (dx, dy) => onHead(dx, dy) && ((dx - ox) / rx) ** 2 + ((dy - oy) / ry) ** 2 <= 1);
    oval(x, y, width + 0.6, height + 0.3, COLOR.white);
    oval(x + px, y + py, Math.max(1.1, width - 0.7), height - 1, COLOR.eye);
    pen.rect(x + px - 1, y + py - 2, 1, 1, COLOR.white);
  };

  const away = f[2] < 0;
  if (!away) crest();
  if (away) beak();
  pen.sprite(
    (p) => {
      p.ellipse(cx, cy, RX, RY, COLOR.plumage);
      p.ellipse(cx - 3, cy - 5, 6, 3, COLOR.plumageLight);
      if (!away) {
        const [mx, my] = project(mix([f, 1], [up, -0.3]), 0.62);
        const depth = Math.max(0.42, f[2]);
        const inside = (x: number, y: number) => ((x - cx) / RX) ** 2 + ((y - cy) / RY) ** 2 <= 1;
        p.fill(
          COLOR.cream,
          (x, y) => inside(x, y) && ((x - mx) / (4 + 5 * depth)) ** 2 + ((y - my) / 6.2) ** 2 <= 1,
        );
      }
    },
    { outline: COLOR.outline },
  );
  if (away) crest();
  if (!away) {
    eye(-1);
    eye(1);
    beak();
    if (pose.tear !== undefined) {
      const [x, y] = project(mix([f, 1], [right, 0.75], [up, 0]), 0.9);
      pen.rect(x, y + pose.tear, 2, 3, COLOR.tear);
    }
  }
}

/** 날개로 쥔 돋보기. 렌즈 안의 눈은 크게 보인다. */
function drawLens(pen: PixelPen, pose: Pose, headX: number, headY: number, bodyY: number): void {
  const x = Math.round(headX - 6 + normalize(pose.face)[0] * 2);
  const y = Math.round(headY + 1);
  const [px] = pose.pupil ?? [0, 0];
  pen.sprite((p) => p.line(x - 3, y + 5, x - 6, bodyY + 1, 2.2, COLOR.woodDark), { outline: COLOR.outline });
  pen.sprite(
    (p) => {
      p.ellipse(x, y, 6, 6, COLOR.rim);
      p.ellipse(x, y, 4.6, 4.6, COLOR.glass);
      if (pose.eyes === 'blink') p.rect(x - 3, y, 6, 1, COLOR.eye);
      else p.ellipse(x + px, y, 2.4, 3.2, COLOR.eye);
      if (pose.eyes !== 'blink') p.rect(x + px - 1, y - 2, 1, 2, COLOR.white);
    },
    { outline: COLOR.outline },
  );
}

function drawLog(pen: PixelPen): void {
  pen.sprite(
    (p) => {
      p.rect(CENTER_X - 9, GROUND_Y - 8, 18, 9, COLOR.wood);
      p.rect(CENTER_X - 9, GROUND_Y - 2, 18, 3, COLOR.woodDark);
      p.rect(CENTER_X - 6, GROUND_Y - 6, 5, 1, COLOR.woodDark);
      p.rect(CENTER_X + 1, GROUND_Y - 4, 4, 1, COLOR.woodDark);
      p.ellipse(CENTER_X + 9, GROUND_Y - 3.5, 3, 4.5, COLOR.woodCut);
      p.ellipse(CENTER_X + 9, GROUND_Y - 3.5, 1.2, 2, COLOR.wood);
    },
    { outline: COLOR.outline },
  );
}

function drawPose(pen: PixelPen, pose: Pose): void {
  const lift = pose.lift ?? 0;
  const squash = pose.squash ?? 0;
  const [bx, , bz] = normalize(pose.body);
  const ry = 8 - squash;
  const bodyY = GROUND_Y - 3 - ry + lift;
  const headX = CENTER_X + bx + (pose.head?.[0] ?? 0);
  const headY = bodyY - ry - 5 + (pose.head?.[1] ?? 0);
  const away = bz < 0;

  if (!away) drawTail(pen, pose, bodyY);
  drawFeet(pen, pose);
  // 옆을 볼 때 먼 쪽 날개는 몸 뒤에 둔다.
  const far: -1 | 1 = bx > 0 ? 1 : -1;
  const sideways = Math.abs(bx) > 0.5;
  if (sideways && !away) drawWing(pen, pose, far, bodyY);
  drawBody(pen, pose, bodyY, ry);
  if (away) drawTail(pen, pose, bodyY);
  if (!sideways || away) drawWing(pen, pose, far, bodyY);
  const near: -1 | 1 = far === 1 ? -1 : 1;
  drawWing(pen, pose, near, bodyY);
  if (pose.log) drawLog(pen);
  drawHead(pen, pose, headX, headY);
  if (pose.lens) drawLens(pen, pose, headX, headY, bodyY);
}

const FRONT: Vec3 = [0, 0, 1];

/** 네 프레임이 서로 다른 걸음. 두 발이 반대로 움직인다. */
function gait(frame: number, stride: number, height: number): Pose['feet'] {
  const phase = rad(45 + frame * 90);
  const step = (p: number) => [Math.cos(p) * stride, Math.max(0, Math.sin(p)) * height] as const;
  return [step(phase), step(phase + Math.PI)];
}

function travel(face: Vec3, body: Vec3, frame: number): Pose {
  const sideways = Math.abs(normalize(body)[0]);
  const beat = [0, -1, 0, -1][frame]!;
  const flap = [18, 42, 26, 8][frame]!;
  return {
    face,
    body,
    head: [0, [0, 0, 1, 0][frame]!],
    lift: beat,
    feet: gait(frame, 1 + sideways * 4.5, 4),
    wings: { left: flap, right: [8, 26, 42, 18][frame]! },
  };
}

const ACTIONS: Record<string, (frame: number) => Pose> = {
  idle: (frame) =>
    [
      { face: FRONT, body: FRONT },
      { face: FRONT, body: FRONT, head: [0, -1] as const, wings: { left: 18, right: 18 } },
      { face: FRONT, body: FRONT, eyes: 'blink' as const },
      { face: FRONT, body: FRONT, squash: 0.6, head: [0, 1] as const, wings: { left: 20, right: 20 } },
    ][frame]!,
  'running-right': (frame) => ({ ...travel([1, 0.02, 0.18], [1, 0, 0.12], frame), profile: true }),
  'running-left': (frame) => ({ ...travel([-1, 0.02, 0.18], [-1, 0, 0.12], frame), profile: true }),
  up: (frame) => travel([0, -0.9, -0.45], [0, 0, -1], frame),
  down: (frame) => travel([0, 0.8, 0.6], [0, 0, 1], frame),
  'up-right': (frame) => travel([0.72, -0.66, -0.25], [0.7, 0, -0.7], frame),
  'up-left': (frame) => travel([-0.72, -0.66, -0.25], [-0.7, 0, -0.7], frame),
  'down-right': (frame) => travel([0.7, 0.6, 0.5], [0.7, 0, 0.7], frame),
  'down-left': (frame) => travel([-0.7, 0.6, 0.5], [-0.7, 0, 0.7], frame),
  waving: (frame) => ({
    face: [0.12, -0.05, 1],
    body: FRONT,
    roll: [4, 8, 5, 10][frame]!,
    eyes: 'happy',
    wings: { left: 14, right: [105, 140, 118, 160][frame]! },
  }),
  jumping: (frame) =>
    [
      { face: FRONT, body: FRONT, squash: 2, head: [0, 1] as const, wings: { left: 40, right: 40 } },
      { face: [0, -0.12, 1] as const, body: FRONT, lift: -3, wings: { left: 95, right: 95 } },
      { face: [0, -0.12, 1] as const, body: FRONT, lift: -5, droop: 0.12, eyes: 'happy' as const, wings: { left: 135, right: 135 } },
      { face: FRONT, body: FRONT, squash: 1, wings: { left: 24, right: 24 } },
    ][frame]!,
  failed: (frame) => ({
    face: [[0, -0.12, 0.12, 0][frame]!, 0.42, 1],
    beak: 7,
    body: FRONT,
    roll: [0, -9, 9, 0][frame]!,
    eyes: 'dizzy',
    squash: [0.5, 1.5, 1.5, 2][frame]!,
    head: [[0, -1, 1, 0][frame]!, [1, 2, 2, 3][frame]!],
    droop: 1,
    wings: { left: 4, right: 4 },
    tear: [0, 1, 2, 4][frame]!,
  }),
  waiting: (frame) => ({
    face: [0, -0.16, 1],
    body: FRONT,
    roll: [-14, -18, -14, -10][frame]!,
    eyes: frame === 2 ? 'blink' : 'open',
    pupil: [0, -1],
    wings: { left: [70, 80, 76, 66][frame]!, right: [70, 80, 76, 66][frame]! },
    feet: [[0, 0], [1, [0, 3, 1, 0][frame]!]],
  }),
  running: (frame) => ({
    face: [0, [-0.1, 0.55, 0.95, 0.5][frame]!, [1, 0.8, 0.45, 0.8][frame]!],
    body: FRONT,
    eyes: frame === 2 ? 'blink' : 'open',
    head: [0, [-1, 1, 5, 2][frame]!],
    wings: { left: 30, right: 30 },
    log: true,
  }),
  review: (frame) => ({
    face: [[-0.14, 0, 0.14, 0.06][frame]!, 0.12, 1],
    body: FRONT,
    roll: [-5, -7, -9, -6][frame]!,
    eyes: frame === 1 ? 'blink' : 'open',
    pupil: [[-1, 0, 1, 0][frame]!, 1],
    head: [[-1, 0, 1, 0][frame]!, [1, 1, 2, 0][frame]!],
    wings: { left: 62, right: 16 },
    lens: true,
  }),
};

export default function draw({ pen, cell }: DrawInput): void {
  if (cell.kind === 'neutral') {
    drawPose(pen, { face: FRONT, body: FRONT });
    return;
  }
  if (cell.kind === 'gaze') {
    const angle = rad(cell.degrees);
    const turn = rad(52);
    const dx = Math.sin(angle) * Math.sin(turn);
    const dy = -Math.cos(angle) * Math.sin(turn);
    drawPose(pen, {
      face: [dx, dy, Math.cos(turn)],
      body: FRONT,
      head: [Math.round(Math.sin(angle) * 1.5), Math.round(-Math.cos(angle))],
    });
    return;
  }
  const pose = ACTIONS[cell.action];
  if (!pose) throw new Error(`그리는 법이 없는 동작입니다: ${cell.action}`);
  drawPose(pen, pose(cell.frame));
}
