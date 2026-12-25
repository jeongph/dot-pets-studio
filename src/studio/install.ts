import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { assertId } from './character.ts';
import { StudioError } from './errors.ts';
import { MANIFEST_FILE, serializeManifest, SPRITESHEET_FILE, type PetManifest } from './manifest.ts';
import type { PetFiles } from './pet-zip.ts';

const STAGED_MANIFEST = 'manifest.ready';

export function defaultCodexHome(env: NodeJS.ProcessEnv = process.env): string {
  return env.CODEX_HOME ? path.resolve(env.CODEX_HOME) : path.join(homedir(), '.codex');
}

/**
 * 검사를 통과한 펫을 새 폴더에 설치한다. 같은 이름의 폴더가 있으면 건드리지 않고 멈춘다.
 * 준비가 덜 된 폴더를 앱이 펫으로 읽지 않도록, 준비하는 동안에는 pet.json을 다른 이름으로 두고,
 * 시트를 먼저 옮긴 뒤 마지막에 pet.json으로 이름을 바꾼다.
 * 이 절차와 실패했을 때 되돌리는 방식은 hatch-pet 스킬의 package_pet.py(Apache License 2.0)를 TypeScript로 옮기고 고친 것이다.
 * 라이선스 전문: .agents/skills/dot-pets/LICENSE-hatch-pet.txt
 */
export async function installPet(pet: PetFiles, codexHome: string, as: string = pet.folder): Promise<string> {
  assertId(as);
  const sheet = pet.entries.get(SPRITESHEET_FILE);
  const manifestBytes = pet.entries.get(MANIFEST_FILE);
  if (!sheet || !manifestBytes) throw new StudioError('설치할 파일이 빠져 있습니다.');
  const manifest = { ...(JSON.parse(new TextDecoder().decode(manifestBytes)) as PetManifest), id: as };

  const petsDir = path.join(codexHome, 'pets');
  const destination = path.join(petsDir, as);
  const refuse = () =>
    new StudioError(
      `이미 있는 펫이라 설치하지 않았습니다: ${destination}\n다른 이름으로 설치하려면 --as <새 id>를 붙여 주세요.`,
    );
  if (existsSync(destination)) throw refuse();
  await mkdir(petsDir, { recursive: true });

  const staging = await mkdtemp(path.join(petsDir, '.dot-pets-'));
  try {
    await writeFile(path.join(staging, SPRITESHEET_FILE), sheet);
    await writeFile(path.join(staging, STAGED_MANIFEST), serializeManifest(manifest));
    try {
      await mkdir(destination);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw refuse();
      throw error;
    }
    try {
      await rename(path.join(staging, SPRITESHEET_FILE), path.join(destination, SPRITESHEET_FILE));
      await rename(path.join(staging, STAGED_MANIFEST), path.join(destination, MANIFEST_FILE));
    } catch (error) {
      // 방금 만든 폴더만 되돌린다.
      await rm(path.join(destination, SPRITESHEET_FILE), { force: true });
      if ((await readdir(destination)).length === 0) await rmdir(destination);
      throw error;
    }
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
  return destination;
}
