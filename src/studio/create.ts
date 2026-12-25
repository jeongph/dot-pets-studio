import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { DEFAULT_SPEC_VERSION, getSpec } from '../spec/index.ts';
import { parsePixelScale, resolveInside, type Character, type SourceConfig, type Workspace } from './character.ts';
import { StudioError, messageOf } from './errors.ts';
import { MANIFEST_FILE, SPRITESHEET_FILE } from './manifest.ts';
import { readBuiltPet } from './pet-files.ts';
import { unpackPetZip } from './pet-zip.ts';
import { crop } from './raster.ts';
import { decodeImage } from './webp.ts';

export interface Labels {
  displayName?: string | undefined;
  description?: string | undefined;
}

export const templates = ['draw', 'frames'] as const;
export type Template = (typeof templates)[number];

/** 새 캐릭터 폴더를 만들고 채운다. 도중에 실패하면 만든 폴더를 치운다. */
async function createCharacter(workspace: Workspace, id: string, fill: (dir: string) => Promise<void>): Promise<string> {
  const dir = workspace.characterDir(id);
  await mkdir(workspace.charactersDir, { recursive: true });
  try {
    await mkdir(dir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new StudioError(`이미 있는 캐릭터입니다: ${id}`);
    throw error;
  }
  try {
    await mkdir(path.join(dir, 'references'));
    await fill(dir);
  } catch (error) {
    // 방금 만든 폴더라 지워도 잃을 것이 없다. 남겨 두면 다시 시도할 때 막힌다.
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
  return dir;
}

function parseManifest(text: string, where: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('객체가 아닙니다');
    return parsed as Record<string, unknown>;
  } catch (error) {
    throw new StudioError(`${where}의 ${MANIFEST_FILE}을 읽을 수 없습니다: ${messageOf(error)}`);
  }
}

async function writeConfig(dir: string, id: string, labels: Labels, source: SourceConfig): Promise<void> {
  const config = {
    id,
    displayName: labels.displayName?.trim() || id,
    description: labels.description?.trim() || `${labels.displayName?.trim() || id} 캐릭터`,
    specVersion: DEFAULT_SPEC_VERSION,
    source,
    references: [],
  };
  await writeFile(path.join(dir, 'character.json'), `${JSON.stringify(config, null, 2)}\n`);
}

/** 템플릿을 복사해 새 캐릭터 폴더를 만든다. */
export async function createFromTemplate(
  workspace: Workspace,
  templatesDir: string,
  id: string,
  template: Template,
  labels: Labels,
): Promise<string> {
  const from = path.join(templatesDir, template);
  const raw = JSON.parse(await readFile(path.join(from, 'character.json'), 'utf8')) as { source: SourceConfig };
  return createCharacter(workspace, id, async (dir) => {
    await cp(from, dir, { recursive: true, filter: (file) => path.basename(file) !== '.DS_Store' });
    await writeConfig(dir, id, labels, raw.source);
  });
}

interface Imported {
  source: SourceConfig;
  labels: Labels;
  write: (dir: string) => Promise<void>;
}

function importSheet(name: string, bytes: Uint8Array, labels: Labels): Imported {
  const file = `source/${name}`;
  return {
    source: { type: 'import', format: 'atlas', path: file },
    labels,
    async write(dir) {
      await mkdir(path.join(dir, 'source'), { recursive: true });
      await writeFile(path.join(dir, file), bytes);
    },
  };
}

function labelsFromManifest(manifest: Record<string, unknown>): Labels {
  const text = (value: unknown) => (typeof value === 'string' ? value : undefined);
  return { displayName: text(manifest.displayName), description: text(manifest.description) };
}

/** 가져올 대상을 살펴 완성 시트인지 프레임 폴더인지 정한다. */
async function inspectImport(from: string, pixelScale: number): Promise<Imported> {
  if (!existsSync(from)) throw new StudioError(`가져올 파일이나 폴더가 없습니다: ${from}`);
  if ((await stat(from)).isDirectory()) {
    const manifestFile = path.join(from, MANIFEST_FILE);
    if (existsSync(manifestFile)) {
      const manifest = parseManifest(await readFile(manifestFile, 'utf8'), '펫 폴더');
      const name = typeof manifest.spritesheetPath === 'string' ? manifest.spritesheetPath : SPRITESHEET_FILE;
      const sheet = resolveInside(from, name);
      if (!existsSync(sheet)) throw new StudioError(`펫 폴더에 시트가 없습니다: ${name}`);
      return importSheet(path.basename(sheet), await readFile(sheet), labelsFromManifest(manifest));
    }
    const images = (await readdir(from, { recursive: true, withFileTypes: true }))
      .filter((entry) => entry.isFile() && !entry.name.startsWith('.') && /\.(png|webp)$/i.test(entry.name))
      .map((entry) => path.relative(from, path.join(entry.parentPath, entry.name)));
    if (images.length === 0) throw new StudioError(`폴더에 pet.json도 PNG, WebP 프레임도 없습니다: ${from}`);
    return {
      source: { type: 'import', format: 'frames', path: 'source/frames', pixelScale },
      labels: {},
      async write(dir) {
        for (const name of images) {
          const target = path.join(dir, 'source', 'frames', name);
          await mkdir(path.dirname(target), { recursive: true });
          await cp(path.join(from, name), target);
        }
      },
    };
  }
  const extension = path.extname(from).toLowerCase();
  const bytes = await readFile(from);
  if (extension === '.zip') {
    const pet = unpackPetZip(bytes, { ignoreSystemFiles: true });
    const manifestBytes = pet.entries.get(MANIFEST_FILE);
    if (!manifestBytes) throw new StudioError(`ZIP에 ${MANIFEST_FILE}이 없습니다.`);
    const manifest = parseManifest(new TextDecoder().decode(manifestBytes), 'ZIP');
    const name = typeof manifest.spritesheetPath === 'string' ? manifest.spritesheetPath : SPRITESHEET_FILE;
    const sheet = pet.entries.get(name);
    if (!sheet) throw new StudioError(`ZIP에 시트가 없습니다: ${name}`);
    return importSheet(path.basename(name), sheet, labelsFromManifest(manifest));
  }
  if (extension === '.webp' || extension === '.png') return importSheet(path.basename(from), bytes, {});
  throw new StudioError('ZIP, 펫 폴더, 프레임 폴더, WebP 또는 PNG 시트만 가져올 수 있습니다.');
}

/** 완성된 펫이나 준비된 프레임을 복사해 새 캐릭터로 등록한다. 원본은 건드리지 않는다. */
export async function importCharacter(
  workspace: Workspace,
  id: string,
  from: string,
  options: Labels & { pixelScale?: number },
): Promise<string> {
  const imported = await inspectImport(path.resolve(from), parsePixelScale(options.pixelScale));
  const labels = {
    displayName: options.displayName ?? imported.labels.displayName,
    description: options.description ?? imported.labels.description,
  };
  return createCharacter(workspace, id, async (dir) => {
    await imported.write(dir);
    await writeConfig(dir, id, labels, imported.source);
  });
}

/** 빌드한 시트를 프레임별 PNG로 나눠 저장한다. 다른 도구에서 손본 뒤 다시 가져올 때 쓴다. */
export async function unpackFrames(workspace: Workspace, character: Character, out: string): Promise<number> {
  const target = path.resolve(out);
  if (existsSync(target)) throw new StudioError(`이미 있는 폴더라 쓰지 않았습니다: ${target}`);
  const spec = getSpec(character.config.specVersion);
  const pet = await readBuiltPet(workspace, character.config.id, spec.version);
  const bytes = pet.entries.get(SPRITESHEET_FILE);
  if (!bytes) throw new StudioError('빌드한 시트가 없습니다.');
  const sheet = await decodeImage(bytes);
  if (sheet.width !== spec.width || sheet.height !== spec.height) throw new StudioError('시트 크기가 규격과 다릅니다.');
  for (const cell of spec.cells) {
    const frame = crop(sheet, cell.col * spec.cellWidth, cell.row * spec.cellHeight, spec.cellWidth, spec.cellHeight);
    const file = path.join(target, `${cell.key}.png`);
    await mkdir(path.dirname(file), { recursive: true });
    await sharp(frame.data, { raw: { width: frame.width, height: frame.height, channels: 4 } }).png().toFile(file);
  }
  return spec.cells.length;
}
