import type { Art } from './art.ts';
import { blend, brightness, INK, lineOn } from './color.ts';
import type { Eyes } from './poses.ts';
import { ellipse, type Point, type Shape } from './shapes.ts';

export const PINK = '#f29aa6';
export const NOSE_PINK = '#e8788a';
const TEAR = '#7cc4f5';

export interface EyeLook {
  state: Eyes;
  iris: string;
  /** 눈 둘레의 털색 */
  around: string;
  /** 얼굴 가운데에서 본 쪽. 왼쪽이 -1 */
  side: number;
  pupil?: Point;
  /** 비스듬히 볼 때 먼 쪽 눈은 좁아 보인다. */
  narrow?: boolean;
}

const CLOSED: Record<Exclude<Eyes, 'open'>, readonly string[]> = {
  blink: ['L...L', '.LLL.'],
  happy: ['.LLL.', 'L...L'],
  shut: ['L..', '.L.', '..L', '.L.', 'L..'],
};

/** 감은 눈을 그렸으면 true */
function drawClosed(art: Art, [x, y]: Point, { state, side, narrow }: EyeLook): boolean {
  if (state === 'open') return false;
  const rows = CLOSED[state].map((row) => (side > 0 ? [...row].reverse().join('') : row)).map((row) => (narrow ? row.slice(0, -1) : row));
  art.stamp(x, y + (state === 'shut' ? 0 : 0.5), rows, { L: lineOn });
  return true;
}

/** 어두운 털에 어두운 눈이 묻히지 않게 둘레를 조금 밝힌다. */
function liftFromFur(art: Art, [x, y]: Point, around: string, rx: number, ry: number): void {
  if (brightness(around) < 0.42) art.tint(ellipse(x, y, rx, ry), (color) => blend(color, '#ffffff', 0.2));
}

/** 고양이 눈. 홍채가 넓게 보이고 위쪽에 눈꺼풀 선이 있다. */
export function drawCatEye(art: Art, at: Point, look: EyeLook): void {
  if (drawClosed(art, at, look)) return;
  const { iris, around, pupil: [px, py] = [0, 0], narrow } = look;
  if (brightness(iris) < 0.42) liftFromFur(art, at, around, 3.4, 3.4);
  const columns = narrow ? 4 : 5;
  const left = Math.round(at[0] - columns / 2);
  const top = Math.round(at[1] - 2.5);
  const start = 1 + px;
  for (let y = 0; y < 5; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      if ((x === 0 || x === columns - 1) && (y === 0 || y === 4)) continue;
      const dx = x - start;
      const dy = y - 1 - py;
      const inPupil = dx >= 0 && dx < (narrow ? 2 : 3) && dy >= 0 && dy < 3;
      const shine = (dy === 0 && (dx === 0 || dx === 1)) || (dy === 1 && dx === 0);
      art.set(left + x, top + y, inPupil && shine ? '#ffffff' : inPupil || y === 0 ? INK : iris);
    }
  }
}

/** 강아지와 토끼의 눈. 까맣고 아래쪽에 눈동자 색이 비친다. */
export function drawRoundEye(art: Art, at: Point, look: EyeLook): void {
  if (drawClosed(art, at, look)) return;
  const { iris, around, narrow } = look;
  liftFromFur(art, at, around, 3, 3.6);
  const rows = ['.KK.', 'KWWK', 'KWIK', 'KIIK', '.KK.'];
  art.stamp(at[0], at[1], narrow ? rows.map((row) => row.slice(0, 2) + row.slice(3)) : rows, { K: INK, W: '#ffffff', I: iris });
}

/** 볼의 홍조. 고개를 돌리거나 숙여도 얼굴 밖으로 나가지 않는다. */
export function drawBlush(art: Art, [x, y]: Point, width: number, face: Shape): void {
  art.stamp(x, y, ['P'.repeat(width)], { P: (under) => blend(under, PINK, 0.55) }, face);
}

/** 볼을 타고 흐르는 눈물. 턱으로 갈수록 얼굴이 좁아지므로, 몸을 벗어나면 안쪽으로 붙인다. */
export function drawTear(art: Art, [x, y]: Point, fall: number, side: -1 | 1): void {
  const rows = ['.T.', 'TTT', 'TST', '.T.'];
  const top = Math.round(y + fall - 2);
  const onBody = (left: number) => rows.every((row, dy) => [...row].every((dot, dx) => dot === '.' || art.get(left + dx, top + dy)));
  let left = Math.round(x - 1.5);
  for (let moved = 0; moved < 6 && !onBody(left); moved += 1) left -= side;
  art.stamp(left + 1.5, top + 2, rows, { T: () => TEAR, S: () => '#ffffff' });
}
