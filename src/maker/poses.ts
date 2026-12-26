import type { ActionId, CellSpec } from '../spec/index.ts';

/**
 * 칸마다 무엇을 하는지. 어떤 동물이 어떻게 하는지는 cat.ts, dog.ts, rabbit.ts가 정한다.
 * 거리는 도트 단위이고 x는 오른쪽, y는 아래가 양수다.
 */

export type Eyes = 'open' | 'blink' | 'happy' | 'shut';
type Pair = readonly [x: number, y: number];

export interface SitPose {
  kind: 'sit';
  /** 얼굴이 향하는 쪽. 눈, 코, 입이 이만큼 옮겨 간다. */
  look: Pair;
  /** 눈동자만 따로 움직이는 거리 */
  pupil: Pair;
  /** 고개를 기울인 각도 */
  tilt: number;
  /** 머리만 옮기는 거리 */
  nod: Pair;
  eyes: Eyes;
  /** 몸을 웅크려 낮아진 만큼 */
  crouch: number;
  /** 바닥에서 뜬 높이 */
  lift: number;
  /** 앞발을 든 정도. 0은 바닥, 1은 얼굴 옆 */
  paws: Pair;
  /** 귀가 누운 정도. 0은 평소, 1은 완전히 누움 */
  ears: number;
  /** 꼬리를 흔든 정도. -1부터 1 */
  wag: number;
  prop?: 'laptop' | 'lens';
  /** 노트북을 두드리는 발. 0은 왼쪽, 1은 오른쪽 */
  tap: 0 | 1;
  /** 눈물이 흘러내린 거리. 없으면 울지 않는다. */
  tear?: number;
}

export interface WalkPose {
  kind: 'walk';
  /** 가는 방향. 왼쪽으로 가는 모습은 오른쪽 그림을 뒤집는다. */
  view: 'side' | 'front' | 'back' | 'front-side' | 'back-side';
  mirrored: boolean;
  /** 네 걸음 가운데 몇 번째인지 */
  step: number;
}

export type Pose = SitPose | WalkPose;

const SIT: SitPose = { kind: 'sit', look: [0, 0], pupil: [0, 0], tilt: 0, nod: [0, 0], eyes: 'open', crouch: 0, lift: 0, paws: [0, 0], ears: 0, wag: 0, tap: 0 };

const sit = (change: Partial<SitPose>): SitPose => ({ ...SIT, ...change });
const walk = (view: WalkPose['view'], mirrored = false) => (step: number): WalkPose => ({ kind: 'walk', view, mirrored, step });

const ACTIONS: Record<ActionId, (frame: number) => Pose> = {
  idle: (frame) =>
    [
      sit({}),
      sit({ nod: [0, 1], crouch: 1, wag: 0.6 }),
      sit({ eyes: 'blink', wag: 1 }),
      sit({ look: [1.4, 0], ears: 0.25, wag: -0.5 }),
    ][frame]!,
  'running-right': walk('side'),
  'running-left': walk('side', true),
  up: walk('back'),
  down: walk('front'),
  'up-right': walk('back-side'),
  'up-left': walk('back-side', true),
  'down-right': walk('front-side'),
  'down-left': walk('front-side', true),
  waving: (frame) => sit({ eyes: 'happy', tilt: [4, 7, 4, 7][frame]!, paws: [[0.88, 1.08, 0.94, 1.16][frame]!, 0], wag: [-1, 0.2, 1, 0][frame]! }),
  jumping: (frame) =>
    [
      sit({ crouch: 3, nod: [0, 1], ears: 0.3, wag: -0.5 }),
      sit({ lift: 2, paws: [0.45, 0.45], ears: 0.35, wag: 0.4 }),
      sit({ lift: 4, paws: [0.85, 0.85], eyes: 'happy', ears: 0.5, wag: 1 }),
      sit({ crouch: 1.5, eyes: 'happy', ears: 0.15, wag: 0 }),
    ][frame]!,
  failed: (frame) =>
    sit({
      look: [[0, -1, 1, 0][frame]!, 2],
      tilt: [0, -4, 4, 0][frame]!,
      nod: [0, [2, 3, 3, 4][frame]!],
      eyes: 'shut',
      crouch: 3,
      ears: 1,
      wag: -1,
      tear: [0, 1, 2, 4][frame]!,
    }),
  waiting: (frame) =>
    sit({
      look: [0, -1.5],
      pupil: [0, -1],
      tilt: [-10, -13, -10, -7][frame]!,
      eyes: frame === 2 ? 'blink' : 'open',
      paws: [0, [0, 0.12, 0.2, 0.08][frame]!],
      wag: [0, 0.6, 1, 0.4][frame]!,
    }),
  running: (frame) =>
    sit({
      look: [[-1, 0, 1, 0][frame]!, [2, 2, 2, 1][frame]!],
      pupil: [0, 1],
      nod: [0, [0, 1, 0, 1][frame]!],
      eyes: frame === 3 ? 'blink' : 'open',
      prop: 'laptop',
      tap: ([0, 1, 0, 1] as const)[frame]!,
      wag: [0, 0.5, 1, 0.5][frame]!,
    }),
  review: (frame) =>
    sit({
      look: [[-1.5, 0, 1.5, 0][frame]!, [1, 1.6, 1, 0.4][frame]!],
      pupil: [[-1, 0, 1, 0][frame]!, 0],
      tilt: [-3, -5, -7, -5][frame]!,
      nod: [[-1, 0, 1, 0][frame]!, [0, 1, 0, 0][frame]!],
      paws: [0.8, 0],
      prop: 'lens',
      wag: [0, 0.4, 0.8, 0.4][frame]!,
    }),
};

export function poseOf(cell: CellSpec): Pose {
  if (cell.kind === 'neutral') return SIT;
  if (cell.kind === 'gaze') {
    const angle = (cell.degrees * Math.PI) / 180;
    const [x, y] = [Math.sin(angle), -Math.cos(angle)];
    return sit({ look: [x * 3.6, y * 2.8], pupil: [Math.round(x), Math.round(y)], nod: [Math.round(x), Math.round(y * 0.8)] });
  }
  return ACTIONS[cell.action as ActionId](cell.frame);
}

/** 네 걸음 가운데 step번째에 발이 앞으로 나간 정도(-1부터 1)와 든 정도(0부터 1). late는 반 바퀴 늦게 딛는 발이다. */
export function footAt(step: number, late: boolean): { swing: number; raise: number } {
  const angle = ((45 + step * 90 + (late ? 180 : 0)) * Math.PI) / 180;
  return { swing: Math.cos(angle), raise: Math.max(0, Math.sin(angle)) };
}
