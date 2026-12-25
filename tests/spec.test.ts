import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findCell, getSpec, v3 } from '../src/spec/index.ts';
import { createProgram, getTrack, locateCell, movementFrame, nextPosition } from '../src/spec/playback.ts';

test('v3 시트는 192×208 칸이 8열 17행인 1536×3536이다', () => {
  assert.deepEqual([v3.cellWidth, v3.cellHeight, v3.columns, v3.rows], [192, 208, 8, 17]);
  assert.deepEqual([v3.width, v3.height], [1536, 3536]);
});

test('동작 행의 순서가 공식 순서와 같고 0~3열을 쓴다', () => {
  const rows = new Map(v3.actions.map((action) => [action.row, action.id]));
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6, 7, 8].map((row) => rows.get(row)),
    ['idle', 'running-right', 'running-left', 'waving', 'jumping', 'failed', 'waiting', 'running', 'review'],
  );
  assert.deepEqual(
    [11, 12, 13, 14, 15, 16].map((row) => rows.get(row)),
    ['up', 'down', 'up-right', 'up-left', 'down-right', 'down-left'],
  );
  for (const action of v3.actions) {
    const columns = v3.cells.filter((cell) => cell.kind === 'action' && cell.action === action.id).map((cell) => cell.col);
    assert.deepEqual(columns, [0, 1, 2, 3], action.id);
  }
});

test('시선 16개는 9~10행에 있고 중립은 0행 6열에 있다', () => {
  const gaze = v3.cells.filter((cell) => cell.kind === 'gaze');
  assert.deepEqual(gaze.map((cell) => cell.degrees), Array.from({ length: 16 }, (_, i) => i * 22.5));
  assert.deepEqual([gaze[0]!.row, gaze[0]!.col], [9, 0]);
  assert.deepEqual([gaze[7]!.row, gaze[7]!.col], [9, 7]);
  assert.deepEqual([gaze[8]!.row, gaze[8]!.col], [10, 0]);
  assert.deepEqual([gaze[15]!.row, gaze[15]!.col], [10, 7]);
  assert.equal(findCell(v3, 0, 6)?.kind, 'neutral');
  assert.equal(findCell(v3, 0, 4), undefined);
  assert.equal(v3.cells.length, 15 * 4 + 16 + 1);
  assert.equal(new Set(v3.cells.map((cell) => `${cell.row},${cell.col}`)).size, v3.cells.length);
});

test('없는 규격 버전은 지원 목록과 함께 거절한다', () => {
  assert.throws(() => getSpec(9), /지원하지 않는 규격 버전입니다: 9 \(지원: 3\)/);
});

test('쉬기로 돌아가게 하면 동작을 세 번 보여 준 뒤 쉬기를 되풀이한다', () => {
  const program = createProgram(v3, 'waving', true);
  assert.equal(program.ownLength, 12);
  assert.equal(program.steps.length, 16);
  assert.equal(nextPosition(program, 15), 12);
  assert.equal(program.steps[12]!.cell.key, 'idle/0');
  assert.equal(createProgram(v3, 'waving', false).steps.length, 4);
  assert.equal(createProgram(v3, 'up', true).steps.length, 4, '이동은 끄는 동안 계속 되풀이한다');
});

test('이동 프레임은 120ms마다 바뀌고 네 번째 뒤에 처음으로 돌아간다', () => {
  const track = getTrack(v3, 'down-left');
  const keys = [0, 119, 120, 359, 360, 479, 480].map((elapsed) => movementFrame(track, elapsed).cell.key);
  assert.deepEqual(
    keys,
    ['down-left/0', 'down-left/0', 'down-left/1', 'down-left/2', 'down-left/3', 'down-left/3', 'down-left/0'],
  );
});

test('시트의 모든 칸에서 동작과 프레임을 되찾을 수 있다', () => {
  for (const cell of v3.cells) {
    const { track, frame } = locateCell(v3, cell);
    assert.equal(getTrack(v3, track).frames[frame]!.cell.key, cell.key);
  }
});
