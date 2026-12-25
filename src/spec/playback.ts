import { getAction } from './index.ts';
import type { Gaze } from './motion.ts';
import type { CellSpec, PetSpec } from './types.ts';

/** 화면에서 고를 수 있는 재생 묶음. 동작 하나 또는 시선 전체다. */
export interface Track {
  id: string;
  label: string;
  frames: readonly TrackFrame[];
}

export interface TrackFrame {
  cell: CellSpec;
  duration: number;
}

export const GAZE_TRACK = 'gaze';
const GAZE_DURATION = 160;
/** 상태 동작을 이만큼 보여 준 뒤 쉬기로 돌아간다. */
const STATE_REPEATS = 3;

export function getTrack(spec: PetSpec, id: string): Track {
  if (id === GAZE_TRACK) {
    const neutral = spec.cells.filter((cell) => cell.kind === 'neutral');
    const gaze = spec.cells.filter((cell) => cell.kind === 'gaze');
    return { id, label: '시선', frames: [...neutral, ...gaze].map((cell) => ({ cell, duration: GAZE_DURATION })) };
  }
  const action = getAction(spec, id);
  const cells = spec.cells.filter((cell) => cell.kind === 'action' && cell.action === id);
  return { id, label: action.label, frames: cells.map((cell, i) => ({ cell, duration: action.durations[i]! })) };
}

/** 시선 묶음에서의 순서. 중립이 맨 앞이다. */
export function gazeFrame(gaze: Gaze): number {
  return gaze.kind === 'neutral' ? 0 : gaze.index + 1;
}

/** 칸이 속한 묶음과 그 안의 순서 */
export function locateCell(spec: PetSpec, cell: CellSpec): { track: string; frame: number } {
  const track = cell.kind === 'action' ? cell.action : GAZE_TRACK;
  const frame = getTrack(spec, track).frames.findIndex((item) => item.cell.key === cell.key);
  return { track, frame };
}

export interface Program {
  steps: readonly TrackFrame[];
  /** 끝까지 재생한 뒤 돌아갈 위치 */
  loopStart: number;
  /** 고른 묶음에 속하는 앞부분의 길이. 그 뒤는 쉬기 동작이다. */
  ownLength: number;
}

export function createProgram(spec: PetSpec, trackId: string, returnsToIdle: boolean): Program {
  const { frames } = getTrack(spec, trackId);
  const action = spec.actions.find((item) => item.id === trackId);
  if (!returnsToIdle || trackId === 'idle' || action?.kind !== 'state') {
    return { steps: frames, loopStart: 0, ownLength: frames.length };
  }
  const own = Array.from({ length: STATE_REPEATS }, () => frames).flat();
  return { steps: [...own, ...getTrack(spec, 'idle').frames], loopStart: own.length, ownLength: own.length };
}

export function nextPosition(program: Program, position: number): number {
  return position + 1 < program.steps.length ? position + 1 : program.loopStart;
}

/** 드래그 중에는 방향이 바뀌어도 걸음이 처음부터 다시 시작하지 않도록 경과 시간으로 프레임을 정한다. */
export function movementFrame(track: Track, elapsed: number): TrackFrame {
  const duration = track.frames[0]!.duration;
  return track.frames[Math.floor(Math.max(0, elapsed) / duration) % track.frames.length]!;
}
