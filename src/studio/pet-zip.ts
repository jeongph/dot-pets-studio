import { strToU8, unzipSync, zipSync } from 'fflate';
import { StudioError, messageOf } from './errors.ts';
import { MANIFEST_FILE, SPRITESHEET_FILE } from './manifest.ts';

/** 펫 폴더 하나의 내용. 빌드 폴더에서 읽었든 ZIP에서 읽었든 같은 모양이다. */
export interface PetFiles {
  folder: string;
  entries: Map<string, Uint8Array>;
}

/** macOS가 압축할 때 끼워 넣는 파일 */
const isSystemFile = (name: string) => name.startsWith('__MACOSX/') || name.endsWith('/.DS_Store') || name === '.DS_Store';

/** 검사할 때는 군더더기 파일도 문제로 보고, 남이 만든 ZIP을 가져올 때만 ignoreSystemFiles로 넘긴다. */
export function unpackPetZip(bytes: Uint8Array, { ignoreSystemFiles = false } = {}): PetFiles {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch (error) {
    throw new StudioError(`ZIP을 읽을 수 없습니다: ${messageOf(error)}`);
  }
  const entries = new Map<string, Uint8Array>();
  const folders = new Set<string>();
  for (const [name, data] of Object.entries(files)) {
    if (name.endsWith('/') || (ignoreSystemFiles && isSystemFile(name))) continue;
    const parts = name.split('/');
    if (parts.length !== 2 || parts.some((part) => part === '' || part === '.' || part === '..' || part.includes('\\'))) {
      throw new StudioError(`ZIP 안의 경로가 <id>/파일 형식이 아닙니다: ${name}`);
    }
    folders.add(parts[0]!);
    entries.set(parts[1]!, data);
  }
  const [folder] = folders;
  if (folders.size !== 1 || !folder) throw new StudioError('ZIP에는 펫 폴더가 하나만 있어야 합니다.');
  return { folder, entries };
}

/** 같은 내용이면 항상 같은 바이트가 나오도록 시각을 고정한다. */
export function packPetZip(pet: PetFiles): Uint8Array {
  const contents: Record<string, Uint8Array> = {};
  for (const name of [MANIFEST_FILE, SPRITESHEET_FILE]) {
    const data = pet.entries.get(name);
    if (!data) throw new StudioError(`ZIP에 넣을 ${name}이 없습니다.`);
    contents[`${pet.folder}/${name}`] = data;
  }
  return zipSync(contents, { level: 9, mtime: new Date(1980, 0, 1) });
}

export function textEntry(value: string): Uint8Array {
  return strToU8(value);
}
