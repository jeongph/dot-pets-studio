import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_SPEC_VERSION, supportedVersions } from '../spec/index.ts';
import { StudioError, messageOf } from './errors.ts';

export type SourceConfig =
  | { type: 'draw'; entry: string; pixelScale: number }
  | { type: 'import'; format: 'atlas'; path: string }
  | { type: 'import'; format: 'frames'; path: string; pixelScale: number };

export interface CharacterConfig {
  id: string;
  displayName: string;
  description: string;
  specVersion: number;
  source: SourceConfig;
  references: string[];
}

export interface Character {
  config: CharacterConfig;
  dir: string;
}

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function assertId(id: string): void {
  if (!ID_PATTERN.test(id) || id.length > 64) {
    throw new StudioError(`id는 영문 소문자, 숫자, 하이픈만 써서 64자 이내로 지어 주세요: "${id}"`);
  }
}

/** 기준 폴더 밖을 가리키는 경로를 막는다. */
export function resolveInside(root: string, relative: string): string {
  const resolved = path.resolve(root, relative);
  const back = path.relative(root, resolved);
  if (back === '' || back.startsWith('..') || path.isAbsolute(back)) {
    throw new StudioError(`폴더 밖을 가리키는 경로는 쓸 수 없습니다: ${relative}`);
  }
  return resolved;
}

function text(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new StudioError(`character.json의 ${field}에 글자를 넣어 주세요.`);
  }
  return value.trim();
}

export function parsePixelScale(value: unknown): number {
  if (value === undefined) return 1;
  if (value === 1 || value === 2 || value === 4 || value === 8 || value === 16) return value;
  throw new StudioError('source.pixelScale은 1, 2, 4, 8, 16 가운데 하나여야 합니다.');
}

function parseSource(value: unknown): SourceConfig {
  if (typeof value !== 'object' || value === null) {
    throw new StudioError('character.json에 source가 없습니다.');
  }
  const source = value as Record<string, unknown>;
  if (source.type === 'draw') {
    return { type: 'draw', entry: text(source.entry, 'source.entry'), pixelScale: parsePixelScale(source.pixelScale) };
  }
  if (source.type === 'import' && source.format === 'atlas') {
    return { type: 'import', format: 'atlas', path: text(source.path, 'source.path') };
  }
  if (source.type === 'import' && source.format === 'frames') {
    return {
      type: 'import',
      format: 'frames',
      path: text(source.path, 'source.path'),
      pixelScale: parsePixelScale(source.pixelScale),
    };
  }
  throw new StudioError(
    'source는 {"type":"draw"} 또는 {"type":"import","format":"atlas" 또는 "frames"} 형식이어야 합니다.',
  );
}

export function parseConfig(raw: unknown, folderName: string): CharacterConfig {
  if (typeof raw !== 'object' || raw === null) throw new StudioError('character.json은 객체여야 합니다.');
  const value = raw as Record<string, unknown>;
  const id = text(value.id, 'id');
  assertId(id);
  if (id !== folderName) {
    throw new StudioError(`character.json의 id(${id})와 폴더 이름(${folderName})이 다릅니다.`);
  }
  const specVersion = value.specVersion ?? DEFAULT_SPEC_VERSION;
  if (typeof specVersion !== 'number' || !supportedVersions.includes(specVersion)) {
    throw new StudioError(`specVersion은 ${supportedVersions.join(', ')} 가운데 하나여야 합니다.`);
  }
  const references = value.references ?? [];
  if (!Array.isArray(references) || references.some((item) => typeof item !== 'string')) {
    throw new StudioError('references는 파일 경로 목록이어야 합니다.');
  }
  return {
    id,
    displayName: text(value.displayName, 'displayName'),
    description: text(value.description, 'description'),
    specVersion,
    source: parseSource(value.source),
    references: references as string[],
  };
}

/** 작업 폴더의 위치를 모은다. 테스트는 임시 폴더를 넘긴다. */
export class Workspace {
  readonly root: string;

  constructor(root: string) {
    this.root = path.resolve(root);
  }

  get charactersDir(): string {
    return path.join(this.root, 'characters');
  }

  characterDir(id: string): string {
    assertId(id);
    return path.join(this.charactersDir, id);
  }

  versionDir(id: string, version: number): string {
    return path.join(this.characterDir(id), 'versions', `v${version}`);
  }

  zipPath(id: string, version: number): string {
    assertId(id);
    return path.join(this.root, 'dist', `${id}-v${version}.zip`);
  }

  async listIds(): Promise<string[]> {
    if (!existsSync(this.charactersDir)) return [];
    const entries = await readdir(this.charactersDir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory() && ID_PATTERN.test(entry.name))
      .map((entry) => entry.name)
      .sort();
  }

  async load(id: string): Promise<Character> {
    const dir = this.characterDir(id);
    const file = path.join(dir, 'character.json');
    if (!existsSync(file)) {
      const known = await this.listIds();
      throw new StudioError(`캐릭터를 찾을 수 없습니다: ${id} (있는 캐릭터: ${known.join(', ') || '없음'})`);
    }
    let raw: unknown;
    try {
      raw = JSON.parse(await readFile(file, 'utf8'));
    } catch (error) {
      throw new StudioError(`character.json을 읽을 수 없습니다: ${messageOf(error)}`);
    }
    return { config: parseConfig(raw, id), dir };
  }
}

/** 빌드에 쓰는 파일이 바뀌었는지 알아보는 해시. 결과물과 참고 이미지는 뺀다. */
export async function hashSource(character: Character): Promise<string> {
  const hash = createHash('sha256');
  const skip = new Set(['versions', 'references']);
  const visit = async (dir: string, prefix: string): Promise<void> => {
    const entries = await readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => (a.name < b.name ? -1 : 1));
    for (const entry of entries) {
      if (entry.name.startsWith('.') || (prefix === '' && skip.has(entry.name))) continue;
      const full = path.join(dir, entry.name);
      const name = `${prefix}${entry.name}`;
      if (entry.isDirectory()) {
        await visit(full, `${name}/`);
      } else if (entry.isFile()) {
        hash.update(`${name}\0`).update(await readFile(full)).update('\0');
      }
    }
  };
  await visit(character.dir, '');
  return hash.digest('hex');
}
