import type { ActionSpec, CellSpec, GazeSpec, PetSpec } from './types.ts';

/**
 * 데스크톱 펫 v3 규격.
 * 근거: ChatGPT 앱 26.1218.51550에 든 hatch-pet의 codex-pet-contract.md, animation-rows.md,
 * sprite_layout.py. 재생 시간은 같은 스킬의 preview_pet.py(ACTION_DURATIONS)를 따른다.
 */

export type ActionId =
  | 'idle'
  | 'running-right'
  | 'running-left'
  | 'waving'
  | 'jumping'
  | 'failed'
  | 'waiting'
  | 'running'
  | 'review'
  | 'up'
  | 'down'
  | 'up-right'
  | 'up-left'
  | 'down-right'
  | 'down-left';

const CELL_WIDTH = 192;
const CELL_HEIGHT = 208;
const COLUMNS = 8;
const ROWS = 17;

const move = [120, 120, 120, 120] as const;

const actions: readonly ActionSpec<ActionId>[] = [
  { id: 'idle', label: '쉬기', hint: '할 일이 없을 때', kind: 'state', row: 0, durations: [2010, 990, 1260, 2340] },
  { id: 'running-right', label: '오른쪽 달리기', hint: '오른쪽으로 끌 때', kind: 'movement', row: 1, durations: move },
  { id: 'running-left', label: '왼쪽 달리기', hint: '왼쪽으로 끌 때', kind: 'movement', row: 2, durations: move },
  { id: 'waving', label: '인사', hint: '반갑게 맞을 때', kind: 'state', row: 3, durations: [140, 140, 140, 280] },
  { id: 'jumping', label: '점프', hint: '포인터를 올렸을 때', kind: 'state', row: 4, durations: [175, 175, 175, 315] },
  { id: 'failed', label: '실패', hint: '작업이 막혔을 때', kind: 'state', row: 5, durations: [280, 280, 280, 380] },
  { id: 'waiting', label: '입력 대기', hint: '답이나 승인을 기다릴 때', kind: 'state', row: 6, durations: [225, 225, 225, 335] },
  { id: 'running', label: '작업 중', hint: '작업을 처리할 때', kind: 'state', row: 7, durations: [180, 180, 180, 280] },
  { id: 'review', label: '검토', hint: '끝난 작업을 살펴볼 때', kind: 'state', row: 8, durations: [225, 225, 225, 355] },
  { id: 'up', label: '위로 이동', hint: '위로 끌 때', kind: 'movement', row: 11, durations: move },
  { id: 'down', label: '아래로 이동', hint: '아래로 끌 때', kind: 'movement', row: 12, durations: move },
  { id: 'up-right', label: '오른쪽 위로 이동', hint: '오른쪽 위로 끌 때', kind: 'movement', row: 13, durations: move },
  { id: 'up-left', label: '왼쪽 위로 이동', hint: '왼쪽 위로 끌 때', kind: 'movement', row: 14, durations: move },
  { id: 'down-right', label: '오른쪽 아래로 이동', hint: '오른쪽 아래로 끌 때', kind: 'movement', row: 15, durations: move },
  { id: 'down-left', label: '왼쪽 아래로 이동', hint: '왼쪽 아래로 끌 때', kind: 'movement', row: 16, durations: move },
];

const gaze: GazeSpec = {
  firstRow: 9,
  count: 16,
  stepDegrees: 22.5,
  neutral: { row: 0, col: 6 },
};

/** 22.5 → `022.5`, 90 → `090`. 공식 도구의 방향 표기와 같다. */
export function gazeKey(degrees: number): string {
  const [whole = '0', fraction] = String(degrees).split('.');
  return whole.padStart(3, '0') + (fraction ? `.${fraction}` : '');
}

function buildCells(): CellSpec<ActionId>[] {
  const cells: CellSpec<ActionId>[] = actions.flatMap((action) =>
    action.durations.map((_, frame) => ({
      kind: 'action' as const,
      action: action.id,
      frame,
      frameCount: action.durations.length,
      row: action.row,
      col: frame,
      key: `${action.id}/${frame}`,
      label: `${action.label} ${frame + 1}번째 프레임`,
    })),
  );
  cells.push({ kind: 'neutral', ...gaze.neutral, key: 'neutral', label: '중립 시선' });
  for (let index = 0; index < gaze.count; index += 1) {
    const degrees = index * gaze.stepDegrees;
    cells.push({
      kind: 'gaze',
      index,
      degrees,
      row: gaze.firstRow + Math.floor(index / COLUMNS),
      col: index % COLUMNS,
      key: `gaze/${gazeKey(degrees)}`,
      label: `시선 ${degrees}도`,
    });
  }
  return cells;
}

export const v3: PetSpec<ActionId> = {
  version: 3,
  cellWidth: CELL_WIDTH,
  cellHeight: CELL_HEIGHT,
  columns: COLUMNS,
  rows: ROWS,
  width: COLUMNS * CELL_WIDTH,
  height: ROWS * CELL_HEIGHT,
  actions,
  gaze,
  cells: buildCells(),
  headings: new Map<number, ActionId>([
    [0, 'up'],
    [45, 'up-right'],
    [90, 'running-right'],
    [135, 'down-right'],
    [180, 'down'],
    [225, 'down-left'],
    [270, 'running-left'],
    [315, 'up-left'],
  ]),
};
