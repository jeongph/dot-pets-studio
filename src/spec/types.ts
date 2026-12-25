/** 펫 스프라이트 규격을 표현하는 타입. 규격이 바뀌면 이 모양에 맞춰 새 파일을 하나 더 만든다. */

export type ActionKind = 'state' | 'movement';

export interface ActionSpec<Id extends string = string> {
  id: Id;
  /** 화면과 검사 결과에 쓰는 이름 */
  label: string;
  /** 이 동작이 언제 보이는지 */
  hint: string;
  kind: ActionKind;
  row: number;
  /** 프레임별 재생 시간(ms). 길이가 곧 프레임 수이고 0열부터 차례로 놓인다. */
  durations: readonly number[];
}

export interface GazeSpec {
  /** 시선 0번이 놓인 행. 한 행을 다 채우면 다음 행으로 넘어간다. */
  firstRow: number;
  /** 12시 방향부터 시계 방향으로 도는 시선 수 */
  count: number;
  stepDegrees: number;
  neutral: { row: number; col: number };
}

export type CellContent<Id extends string = string> =
  | { kind: 'action'; action: Id; frame: number; frameCount: number }
  | { kind: 'gaze'; index: number; degrees: number }
  | { kind: 'neutral' };

export type CellSpec<Id extends string = string> = CellContent<Id> & {
  row: number;
  col: number;
  /** 프레임 파일 이름으로도 쓰는 고유 키. 예: `idle/0`, `gaze/022.5`, `neutral` */
  key: string;
  label: string;
};

export interface PetSpec<Id extends string = string> {
  version: number;
  cellWidth: number;
  cellHeight: number;
  columns: number;
  rows: number;
  width: number;
  height: number;
  actions: readonly ActionSpec<Id>[];
  gaze: GazeSpec;
  /** 그림이 들어가야 하는 모든 칸 */
  cells: readonly CellSpec<Id>[];
  /** 화면 이동 방향(도, 위가 0이고 시계 방향)과 동작의 대응 */
  headings: ReadonlyMap<number, Id>;
}
