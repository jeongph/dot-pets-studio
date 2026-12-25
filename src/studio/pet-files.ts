import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Workspace } from './character.ts';
import { StudioError } from './errors.ts';
import { MANIFEST_FILE, SPRITESHEET_FILE } from './manifest.ts';
import { unpackPetZip, type PetFiles } from './pet-zip.ts';

export async function readBuiltPet(workspace: Workspace, id: string, version: number): Promise<PetFiles> {
  const dir = workspace.versionDir(id, version);
  const entries = new Map<string, Uint8Array>();
  for (const name of [MANIFEST_FILE, SPRITESHEET_FILE]) {
    const file = path.join(dir, name);
    if (existsSync(file)) entries.set(name, await readFile(file));
  }
  if (entries.size === 0) {
    throw new StudioError(`아직 빌드하지 않았습니다. 먼저 실행해 주세요: npm run pet build ${id}`);
  }
  return { folder: id, entries };
}

export async function readZippedPet(workspace: Workspace, id: string, version: number): Promise<PetFiles> {
  const file = workspace.zipPath(id, version);
  if (!existsSync(file)) {
    throw new StudioError(`내보낸 ZIP이 없습니다. 먼저 실행해 주세요: npm run pet pack ${id}`);
  }
  return unpackPetZip(await readFile(file));
}
