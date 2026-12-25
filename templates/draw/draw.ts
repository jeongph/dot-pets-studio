import type { DrawInput } from '../../src/studio/draw-api.ts';
import type { PixelPen } from '../../src/studio/pixel-pen.ts';

/**
 * 시작용 캐릭터. 모든 칸을 채우므로 그대로 빌드해도 검사를 통과한다.
 * 색과 모양을 바꾼 뒤 `npm run pet build <id>`를 다시 실행하면 미리보기가 새로 바뀐다.
 *
 * - 판 크기는 48×52칸이다(192×208픽셀을 pixelScale 4로 나눈 값).
 * - 그림이 칸 가장자리에 닿으면 잘린 것으로 의심하므로 한 칸 이상 비워 둔다.
 * - 부드러운 그림을 원하면 character.json의 pixelScale을 1로 바꾸고 pen 대신 ctx를 쓴다.
 */

const COLOR = {
  outline: '#33283f',
  body: '#8f7be0',
  bodyDark: '#6b57bd',
  face: '#fbeee0',
  eye: '#33283f',
  foot: '#e9a23b',
  wood: '#b9774a',
  paper: '#ffffff',
} as const;

interface Pose {
  /** 바라보는 방향. 화면 기준으로 x는 오른쪽, y는 아래가 양수이며 -1부터 1까지 */
  look?: readonly [number, number];
  /** 뒤돌아 있으면 얼굴을 그리지 않는다. */
  back?: boolean;
  lift?: number;
  squash?: number;
  /** 팔 높이. 0은 아래로 내린 자세, 1은 위로 든 자세 */
  arms?: readonly [number, number];
  feet?: readonly [number, number];
  eyes?: 'open' | 'closed' | 'sad';
  /** 손에 든 물건. 작업 중과 검토를 한눈에 가른다. */
  prop?: 'block' | 'paper';
}

function drawPose(pen: PixelPen, pose: Pose): void {
  const [lookX, lookY] = pose.look ?? [0, 0];
  const lift = pose.lift ?? 0;
  const squash = pose.squash ?? 0;
  const [armLeft, armRight] = pose.arms ?? [0, 0];
  const [footLeft, footRight] = pose.feet ?? [0, 0];
  const y = 31 + squash - lift;

  pen.sprite(
    (p) => {
      p.rect(16, 46 - lift - footLeft, 6, 3, COLOR.foot);
      p.rect(26, 46 - lift - footRight, 6, 3, COLOR.foot);
    },
    { outline: COLOR.outline },
  );
  pen.sprite(
    (p) => {
      p.line(12, y + 2, 7, y + 7 - armLeft * 14, 5, COLOR.bodyDark);
      p.line(36, y + 2, 41, y + 7 - armRight * 14, 5, COLOR.bodyDark);
      // 뿔은 바라보는 쪽으로 기운다. 얼굴이 안 보이는 뒷모습에서도 방향을 알 수 있다.
      p.line(24 + lookX * 6, y - 12, 24 + lookX * 15, y - 17 + (lookY + Math.abs(lookX)) * 5, 5, COLOR.foot);
      p.ellipse(24, y, 14 + squash * 0.5, 15 - squash, COLOR.body);
      p.ellipse(24, y + 10 - squash, 10, 4, COLOR.bodyDark);
    },
    { outline: COLOR.outline },
  );
  if (pose.back) return;

  const faceX = 24 + lookX * 6;
  const faceY = y - 3 + lookY * 5;
  for (const side of [-1, 1]) {
    const x = Math.round(faceX + side * 5 * (1 - Math.abs(lookX) * 0.25));
    const eyeY = Math.round(faceY);
    if (pose.eyes === 'closed') {
      pen.rect(x - 2, eyeY, 4, 1, COLOR.eye);
      continue;
    }
    pen.ellipse(x, eyeY, 3.6, 4.2, COLOR.face);
    pen.rect(x - 1 + Math.round(lookX * 1.4), eyeY - 1 + Math.round(lookY * 1.6), 2, 3, COLOR.eye);
    if (pose.eyes === 'sad') pen.line(x - side * 2, eyeY - 4, x + side * 3, eyeY - 2, 1.6, COLOR.outline);
  }
  // 입은 시선을 따라 조금 더 움직여 고개를 돌린 느낌을 낸다.
  pen.rect(faceX + lookX * 2 - 1.5, faceY + 5, 3, 1, COLOR.eye);

  if (pose.prop === 'block') {
    // 두 손으로 다듬는 나무토막
    pen.sprite((p) => p.rect(14, 40, 20, 5, COLOR.wood), { outline: COLOR.outline });
    pen.sprite(
      (p) => {
        p.ellipse(15, 41 - armLeft * 6, 2.5, 2.5, COLOR.bodyDark);
        p.ellipse(33, 41 - armRight * 6, 2.5, 2.5, COLOR.bodyDark);
      },
      { outline: COLOR.outline },
    );
  } else if (pose.prop === 'paper') {
    // 들고 읽는 종이
    pen.sprite((p) => p.rect(29, 36, 12, 11, COLOR.paper), { outline: COLOR.outline });
    for (const row of [38, 40, 42]) pen.rect(31, row, row === 42 ? 4 : 8, 1, COLOR.bodyDark);
  }
}

/** 네 프레임이 모두 다른 걸음 */
const step = (frame: number): Pose => ({
  lift: [0, 1, 0, 1][frame]!,
  feet: ([[3, 0], [1, 0], [0, 3], [0, 1]] as const)[frame]!,
  arms: ([[0.3, 0], [0.1, 0.1], [0, 0.3], [0.15, 0.05]] as const)[frame]!,
});

const ACTIONS: Record<string, (frame: number) => Pose> = {
  idle: (f) => ({ squash: [0, 1, 0, 0.5][f]!, eyes: f === 2 ? 'closed' : 'open', arms: f === 3 ? [0.1, 0.1] : [0, 0] }),
  'running-right': (f) => ({ ...step(f), look: [1, 0] }),
  'running-left': (f) => ({ ...step(f), look: [-1, 0] }),
  up: (f) => ({ ...step(f), look: [0, -1], back: true }),
  down: (f) => ({ ...step(f), look: [0, 1] }),
  'up-right': (f) => ({ ...step(f), look: [0.7, -0.7], back: true }),
  'up-left': (f) => ({ ...step(f), look: [-0.7, -0.7], back: true }),
  'down-right': (f) => ({ ...step(f), look: [0.7, 0.7] }),
  'down-left': (f) => ({ ...step(f), look: [-0.7, 0.7] }),
  waving: (f) => ({ arms: [0, [0.7, 1, 0.8, 1.1][f]!], eyes: 'closed' }),
  jumping: (f) => ({ lift: [0, 5, 8, 0][f]!, squash: [3, 0, 0, 1.5][f]!, arms: ([[0, 0], [0.6, 0.6], [1, 1], [0.2, 0.2]] as const)[f]! }),
  failed: (f) => ({ squash: [2, 3, 3.5, 4][f]!, look: [[0, -0.15, 0.15, 0][f]!, 0.7], eyes: 'sad' }),
  waiting: (f) => ({ look: [[-0.2, 0, 0.2, 0][f]!, -0.6], arms: [0.55, 0.55], feet: [0, [0, 2, 0, 1][f]!] }),
  running: (f) => ({ look: [0, 0.45], arms: ([[0.5, 0.1], [0.2, 0.4], [0.1, 0.5], [0.4, 0.2]] as const)[f]!, squash: 1, prop: 'block' }),
  review: (f) => ({ look: [[0.1, 0.2, 0.35, 0.2][f]!, [0, 0.1, 0.2, 0.1][f]!], eyes: f === 1 ? 'closed' : 'open', arms: [0, 0.25], prop: 'paper' }),
};

export default function draw({ pen, cell }: DrawInput): void {
  if (cell.kind === 'neutral') return drawPose(pen, {});
  if (cell.kind === 'gaze') {
    const angle = (cell.degrees * Math.PI) / 180;
    return drawPose(pen, { look: [Math.sin(angle), -Math.cos(angle)] });
  }
  const pose = ACTIONS[cell.action];
  if (!pose) throw new Error(`그리는 법이 없는 동작입니다: ${cell.action}`);
  drawPose(pen, pose(cell.frame));
}
