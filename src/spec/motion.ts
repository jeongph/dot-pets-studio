/**
 * 포인터 위치와 이동량을 방향으로 바꾸는 순수 함수.
 * 화면 좌표를 쓰므로 y는 아래로 갈수록 커지고, 각도는 위가 0도이며 시계 방향으로 커진다.
 */

const FULL_TURN = 360;

/** 이보다 적게 움직이면 방향을 새로 정하지 않는다(px). */
export const DRAG_THRESHOLD = 4;
/** 지금 방향에서 이만큼 벗어나기 전에는 방향을 유지한다(도). 경계에서 떨리는 것을 막는다. */
export const HEADING_HOLD_DEGREES = 25;

export function angleFromVector(dx: number, dy: number): number {
  return ((Math.atan2(dx, -dy) * 180) / Math.PI + FULL_TURN) % FULL_TURN;
}

/** 각도를 가장 가까운 칸으로 반올림한다. 경계값은 시계 방향 쪽 칸에 넣는다. */
export function sectorFromAngle(angle: number, count: number): number {
  const step = FULL_TURN / count;
  const normalized = ((angle % FULL_TURN) + FULL_TURN) % FULL_TURN;
  return Math.round(normalized / step) % count;
}

export type Gaze = { kind: 'neutral' } | { kind: 'direction'; index: number };

/** 펫 중심에서 포인터까지의 거리로 시선을 정한다. 반지름 위의 점은 중립이다. */
export function gazeFromPointer(dx: number, dy: number, neutralRadius: number, count = 16): Gaze {
  if (Math.hypot(dx, dy) <= neutralRadius) return { kind: 'neutral' };
  return { kind: 'direction', index: sectorFromAngle(angleFromVector(dx, dy), count) };
}

/** 드래그 이동량으로 8방향 가운데 하나(0, 45, … 315)를 고른다. 아직 정할 수 없으면 이전 값을 돌려준다. */
export function nextHeading(dx: number, dy: number, previous: number | null): number | null {
  if (Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD) return previous;
  const angle = angleFromVector(dx, dy);
  if (previous !== null) {
    const gap = Math.abs(angle - previous);
    if (Math.min(gap, FULL_TURN - gap) <= HEADING_HOLD_DEGREES) return previous;
  }
  return sectorFromAngle(angle, 8) * 45;
}
