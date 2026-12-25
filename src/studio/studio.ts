import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { readBuildState, writeFileAtomic } from './build.ts';
import { resolveInside, type Character, type CharacterConfig, type Workspace } from './character.ts';
import { StudioError, messageOf } from './errors.ts';
import { readBuiltPet, readZippedPet } from './pet-files.ts';
import { packPetZip, unpackPetZip, type PetFiles } from './pet-zip.ts';
import type { CharacterSummary, Report, SheetOrigin } from './report.ts';
import { validatePet } from './validate.ts';

/** CLI와 로컬 서버가 함께 쓰는 작업 모음 */

export async function readPet(workspace: Workspace, id: string, origin: SheetOrigin): Promise<PetFiles> {
  const { config } = await workspace.load(id);
  return origin === 'zip'
    ? readZippedPet(workspace, id, config.specVersion)
    : readBuiltPet(workspace, id, config.specVersion);
}

/** references에 적었지만 캐릭터 폴더에 없는 파일. 빌드와 무관하므로 볼 때마다 확인한다. */
function missingReferences({ dir, config }: Character): string[] {
  return config.references.filter((file) => {
    try {
      return !statSync(resolveInside(dir, file)).isFile();
    } catch {
      return true;
    }
  });
}

/** 저장된 파일을 다시 읽어 검사한다. 빌드본이면 원본이 그 뒤로 바뀌었는지도 알린다. */
export async function inspectPet(workspace: Workspace, id: string, origin: SheetOrigin): Promise<Report> {
  const character = await workspace.load(id);
  const { specVersion } = character.config;
  const pet = await readPet(workspace, id, origin);
  const report = await validatePet(pet, specVersion, id);
  if (origin === 'build') {
    const { record, stale } = await readBuildState(workspace, character, pet);
    for (const note of record?.notes ?? []) {
      report.issues.push({ severity: 'warning', code: 'build-note', message: note });
    }
    const missing = missingReferences(character);
    if (missing.length > 0) {
      const names = missing.map((file) => JSON.stringify(file)).join(', ');
      report.issues.push({ severity: 'warning', code: 'missing-reference', message: `references에 적힌 파일이 캐릭터 폴더에 없습니다: ${names}` });
    }
    if (stale) {
      report.issues.push({ severity: 'warning', code: 'stale-build', message: `${stale} 다시 빌드해야 내보낼 수 있습니다.` });
    }
  }
  return report;
}

export function describeErrors(report: Report): string {
  return report.issues
    .filter((issue) => issue.severity === 'error')
    .map((issue) => `- ${issue.message}`)
    .join('\n');
}

export interface PackResult {
  path: string;
  bytes: number;
  report: Report;
}

/** 검사를 통과한 빌드본만 ZIP으로 만든다. 만든 ZIP도 다시 풀어 같은 검사를 거친다. */
export async function packCharacter(workspace: Workspace, id: string): Promise<PackResult> {
  const { config } = await workspace.load(id);
  const built = await inspectPet(workspace, id, 'build');
  if (!built.ok) throw new StudioError(`검사를 통과하지 못해 ZIP을 만들지 않았습니다.\n${describeErrors(built)}`);
  const stale = built.issues.find((issue) => issue.code === 'stale-build');
  if (stale) throw new StudioError(`${stale.message}\nnpm run pet build ${id}`);
  const zip = packPetZip(await readBuiltPet(workspace, id, config.specVersion));
  const report = await validatePet(unpackPetZip(zip), config.specVersion, id);
  if (!report.ok) throw new StudioError(`만든 ZIP이 검사를 통과하지 못했습니다.\n${describeErrors(report)}`);
  const file = workspace.zipPath(id, config.specVersion);
  await writeFileAtomic(file, zip);
  return { path: file, bytes: zip.length, report };
}

function sourceLabel({ source }: CharacterConfig): string {
  if (source.type === 'draw') return '코드로 그리기';
  return source.format === 'atlas' ? '완성 시트 가져오기' : '프레임 가져오기';
}

async function summarize(workspace: Workspace, id: string): Promise<CharacterSummary> {
  try {
    const character = await workspace.load(id);
    const { config } = character;
    const built = await readBuiltPet(workspace, id, config.specVersion).catch(() => null);
    const state = built && (await readBuildState(workspace, character, built));
    const zipPath = workspace.zipPath(id, config.specVersion);
    let zip: CharacterSummary['zip'] = null;
    if (existsSync(zipPath)) {
      const bytes = await readFile(zipPath);
      let matchesBuild = false;
      try {
        matchesBuild = built !== null && bytes.equals(packPetZip(built));
      } catch {
        // 빌드본에 빠진 파일이 있으면 같은 내용일 수 없다.
      }
      zip = { path: zipPath, bytes: bytes.length, matchesBuild, version: createHash('sha256').update(bytes).digest('hex') };
    }
    return {
      id,
      displayName: config.displayName,
      description: config.description,
      specVersion: config.specVersion,
      sourceLabel: sourceLabel(config),
      problem: null,
      build: state && { builtAt: state.record?.builtAt ?? null, stale: state.stale, version: [state.outputHash, ...missingReferences(character)].join('/') },
      zip,
    };
  } catch (error) {
    return {
      id,
      displayName: id,
      description: '',
      specVersion: 0,
      sourceLabel: '',
      problem: messageOf(error),
      build: null,
      zip: null,
    };
  }
}

export async function summarizeAll(workspace: Workspace): Promise<CharacterSummary[]> {
  return Promise.all((await workspace.listIds()).map((id) => summarize(workspace, id)));
}
