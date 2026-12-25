import type { PetSpec } from './types.ts';
import { v3 } from './v3.ts';

export type * from './types.ts';
export { gazeKey, v3 } from './v3.ts';
export type { ActionId } from './v3.ts';

/** 지원하는 규격 목록. 새 규격은 여기에 등록하면 빌드, 검증, 미리보기가 함께 쓴다. */
const specs = new Map<number, PetSpec>([[v3.version, v3]]);

export const DEFAULT_SPEC_VERSION = v3.version;
export const supportedVersions = [...specs.keys()];

export function getSpec(version: number): PetSpec {
  const spec = specs.get(version);
  if (!spec) {
    throw new Error(`지원하지 않는 규격 버전입니다: ${version} (지원: ${supportedVersions.join(', ')})`);
  }
  return spec;
}

export function findCell(spec: PetSpec, row: number, col: number) {
  return spec.cells.find((cell) => cell.row === row && cell.col === col);
}

export function getAction(spec: PetSpec, id: string) {
  const action = spec.actions.find((item) => item.id === id);
  if (!action) throw new Error(`규격에 없는 동작입니다: ${id}`);
  return action;
}
