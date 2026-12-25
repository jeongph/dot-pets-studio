import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getSpec, type PetSpec } from '../spec/index.ts';
import { hashSource, type Character, type Workspace } from './character.ts';
import { StudioError, messageOf } from './errors.ts';
import { createManifest, MANIFEST_FILE, serializeManifest, SPRITESHEET_FILE } from './manifest.ts';
import { readBuiltPet } from './pet-files.ts';
import type { PetFiles } from './pet-zip.ts';
import { createImage, paste } from './raster.ts';
import { openSource, type FrameSource } from './sources.ts';
import { decodeImage, encodeLosslessWebp } from './webp.ts';
import { readWebpInfo } from './webp-info.ts';

const BUILD_FILE = 'build.json';

export interface BuildRecord {
  specVersion: number;
  sourceHash: string;
  /** 빌드한 결과물의 해시. 손으로 고치거나 바꿔치기한 파일을 알아챈다. */
  outputHash: string;
  builtAt: string;
  notes: string[];
}

export async function writeFileAtomic(file: string, data: string | Uint8Array): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  await writeFile(temporary, data);
  await rename(temporary, file);
}

function hashOutput(manifest: Uint8Array | undefined, sheet: Uint8Array | undefined): string {
  const hash = createHash('sha256');
  for (const bytes of [manifest, sheet]) hash.update(`${bytes?.length ?? -1}:`).update(bytes ?? '');
  return hash.digest('hex');
}

async function composeAtlas(source: FrameSource, spec: PetSpec): Promise<Buffer> {
  const atlas = createImage(spec.width, spec.height);
  for (const cell of spec.cells) {
    const image = await source.frame(cell);
    if (image) paste(atlas, image, cell.col * spec.cellWidth, cell.row * spec.cellHeight);
  }
  return encodeLosslessWebp(atlas);
}

/** 무손실 WebP는 바이트를 그대로 두고, PNG처럼 다른 무손실 원본만 변환한다. */
async function normalizeAtlas(bytes: Uint8Array): Promise<Uint8Array> {
  if (readWebpInfo(bytes)) return bytes;
  try {
    return await encodeLosslessWebp(await decodeImage(bytes));
  } catch (error) {
    throw new StudioError(`가져온 시트를 읽을 수 없습니다: ${messageOf(error)}`);
  }
}

/** 캐릭터 하나를 빌드해 `versions/v<규격>/`에 시트와 매니페스트를 쓴다. */
export async function buildCharacter(workspace: Workspace, character: Character): Promise<BuildRecord> {
  const { config } = character;
  const spec = getSpec(config.specVersion);
  const sourceHash = await hashSource(character);
  const source = await openSource(character, spec);
  const sheet = source.kind === 'atlas' ? await normalizeAtlas(source.bytes) : await composeAtlas(source, spec);
  const manifest = serializeManifest(createManifest(config));
  const record: BuildRecord = {
    specVersion: spec.version,
    sourceHash,
    outputHash: hashOutput(Buffer.from(manifest), sheet),
    builtAt: new Date().toISOString(),
    notes: source.notes,
  };
  const out = workspace.versionDir(config.id, spec.version);
  await writeFileAtomic(path.join(out, SPRITESHEET_FILE), sheet);
  await writeFileAtomic(path.join(out, MANIFEST_FILE), manifest);
  await writeFileAtomic(path.join(out, BUILD_FILE), `${JSON.stringify(record, null, 2)}\n`);
  return record;
}

export async function readBuildRecord(workspace: Workspace, id: string, version: number): Promise<BuildRecord | null> {
  try {
    return JSON.parse(await readFile(path.join(workspace.versionDir(id, version), BUILD_FILE), 'utf8')) as BuildRecord;
  } catch {
    return null;
  }
}

export interface BuildState {
  record: BuildRecord | null;
  /** 지금 있는 결과물의 해시 */
  outputHash: string;
  /** 결과물을 그대로 내보내면 안 되는 이유. 없으면 null */
  stale: string | null;
}

/** 빌드한 뒤에 원본이나 결과물이 바뀌었는지 확인한다. */
export async function readBuildState(workspace: Workspace, character: Character, pet?: PetFiles): Promise<BuildState> {
  const { id, specVersion } = character.config;
  const { entries } = pet ?? (await readBuiltPet(workspace, id, specVersion));
  const outputHash = hashOutput(entries.get(MANIFEST_FILE), entries.get(SPRITESHEET_FILE));
  const record = await readBuildRecord(workspace, id, specVersion);
  let stale: string | null = null;
  if (!record) stale = `${BUILD_FILE}이 없어 원본과 같은 결과물인지 알 수 없습니다.`;
  else if (record.sourceHash !== (await hashSource(character))) stale = '빌드한 뒤에 캐릭터 파일이 바뀌었습니다.';
  else if (record.outputHash !== outputHash) stale = '빌드한 뒤에 결과물 파일이 바뀌었습니다.';
  return { record, outputHash, stale };
}
