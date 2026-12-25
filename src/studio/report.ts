/** 검사 결과의 모양. 화면과 서버가 함께 쓰므로 Node 전용 코드를 넣지 않는다. */

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Issue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  /** 관련 동작의 id. 시선과 중립은 `gaze`, `neutral`이다. */
  action?: string;
  row?: number;
  col?: number;
  /** 시트 전체 기준 픽셀 좌표 */
  box?: Box;
}

export interface SheetInfo {
  bytes: number;
  sha256: string;
  width: number;
  height: number;
  lossless: boolean;
}

export interface Report {
  /** 오류가 하나도 없으면 true. 경고는 막지 않는다. */
  ok: boolean;
  specVersion: number;
  sheet: SheetInfo | null;
  issues: Issue[];
}

export type SheetOrigin = 'build' | 'zip';

export interface CharacterSummary {
  id: string;
  displayName: string;
  description: string;
  specVersion: number;
  sourceLabel: string;
  /** 설정을 읽지 못했을 때의 이유. 있으면 나머지 값은 믿지 않는다. */
  problem: string | null;
  /** stale은 다시 빌드해야 하는 이유, version은 파일 내용이 바뀌면 달라지는 값 */
  build: { builtAt: string | null; stale: string | null; version: string } | null;
  zip: { path: string; bytes: number; matchesBuild: boolean; version: string } | null;
}

export interface OfficialCheck {
  name: string;
  status: 'passed' | 'failed' | 'skipped';
  detail: string;
  warnings: string[];
}

export interface OfficialReport {
  available: boolean;
  /** 공식 도구를 쓸 수 없을 때의 이유 */
  reason: string | null;
  python: string | null;
  skillDir: string | null;
  checks: OfficialCheck[];
}
