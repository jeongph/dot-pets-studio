import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import type { ActionId, CellSpec, PetSpec } from '../spec/index.ts';
import { resolveInside, type Character } from './character.ts';
import type { DrawCharacter } from './draw-api.ts';
import { StudioError, messageOf } from './errors.ts';
import { PixelPen } from './pixel-pen.ts';
import { clearHiddenColor, scaleUp, type RgbaImage } from './raster.ts';
import { decodeImage } from './webp.ts';

/** 칸 하나의 그림을 내주는 공통 창구. 제작 방식이 늘어도 빌드 이후 단계는 이것만 안다. */
export interface FrameSource {
  kind: 'frames';
  /** 준비되지 않은 칸은 null을 돌려준다. 빈칸으로 남겨 검사에서 좌표와 함께 알린다. */
  frame(cell: CellSpec): Promise<RgbaImage | null>;
  /** 빌드는 되지만 확인이 필요한 점 */
  notes: string[];
}

/** 이미 완성된 시트. 다시 조립하지 않고 그대로 검사한다. */
export interface AtlasSource {
  kind: 'atlas';
  bytes: Uint8Array;
  notes: string[];
}

export async function openSource(character: Character, spec: PetSpec): Promise<FrameSource | AtlasSource> {
  const { source } = character.config;
  if (source.type === 'draw') return openDraw(character, spec, source.entry, source.pixelScale);
  if (source.format === 'atlas') return openAtlas(character, source.path);
  return openFrames(character, spec, source.path, source.pixelScale);
}

async function openDraw(character: Character, spec: PetSpec, entry: string, pixelScale: number): Promise<FrameSource> {
  const file = resolveInside(character.dir, entry);
  if (!existsSync(file)) throw new StudioError(`그리기 코드가 없습니다: ${entry}`);
  let draw: DrawCharacter;
  try {
    const module = (await import(pathToFileURL(file).href)) as { default?: unknown };
    if (typeof module.default !== 'function') {
      throw new StudioError(`${entry}는 그리기 함수를 default로 내보내야 합니다.`);
    }
    draw = module.default as DrawCharacter;
  } catch (error) {
    if (error instanceof StudioError) throw error;
    throw new StudioError(`그리기 코드를 불러오지 못했습니다(${entry}): ${messageOf(error)}`);
  }
  const width = spec.cellWidth / pixelScale;
  const height = spec.cellHeight / pixelScale;
  return {
    kind: 'frames',
    notes: [],
    async frame(cell) {
      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext('2d');
      try {
        await draw({ ctx, pen: new PixelPen(ctx, width, height), width, height, cell: cell as CellSpec<ActionId> });
      } catch (error) {
        throw new StudioError(`${cell.label}(${cell.key})을 그리다 멈췄습니다: ${messageOf(error)}`);
      }
      // 그리기 코드가 좌표계를 바꿔 두었어도 판 전체를 읽는다.
      const { data } = ctx.getImageData(0, 0, width, height);
      const image: RgbaImage = { width, height, data: Uint8Array.from(data) };
      clearHiddenColor(image);
      return scaleUp(image, pixelScale);
    },
  };
}

async function openAtlas(character: Character, relative: string): Promise<AtlasSource> {
  const file = resolveInside(character.dir, relative);
  if (!existsSync(file)) throw new StudioError(`불러올 시트가 없습니다: ${relative}`);
  return { kind: 'atlas', bytes: await readFile(file), notes: [] };
}

const FRAME_EXTENSIONS = ['.png', '.webp'];

async function openFrames(
  character: Character,
  spec: PetSpec,
  relative: string,
  pixelScale: number,
): Promise<FrameSource> {
  const root = resolveInside(character.dir, relative);
  if (!existsSync(root)) throw new StudioError(`프레임 폴더가 없습니다: ${relative}`);
  const files = new Map<string, string>();
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name.startsWith('.')) continue;
    const full = path.join(entry.parentPath, entry.name);
    const extension = path.extname(entry.name).toLowerCase();
    if (!FRAME_EXTENSIONS.includes(extension)) continue;
    const key = path.relative(root, full).slice(0, -extension.length).split(path.sep).join('/');
    if (files.has(key)) throw new StudioError(`같은 프레임이 두 형식으로 있습니다: ${key}`);
    files.set(key, full);
  }
  const known = new Set(spec.cells.map((cell) => cell.key));
  const unknown = [...files.keys()].filter((key) => !known.has(key)).sort();
  const width = spec.cellWidth / pixelScale;
  const height = spec.cellHeight / pixelScale;
  return {
    kind: 'frames',
    notes: unknown.length > 0 ? [`규격에 없는 이름이라 쓰지 않은 프레임: ${unknown.join(', ')}`] : [],
    async frame(cell) {
      const file = files.get(cell.key);
      if (!file) return null;
      const image = await decodeImage(await readFile(file)).catch((error: unknown) => {
        throw new StudioError(`프레임을 읽을 수 없습니다(${path.relative(character.dir, file)}): ${messageOf(error)}`);
      });
      if (image.width !== width || image.height !== height) {
        throw new StudioError(
          `${cell.key} 프레임은 ${width}×${height}픽셀이어야 하는데 ${image.width}×${image.height}픽셀입니다.`,
        );
      }
      clearHiddenColor(image);
      return scaleUp(image, pixelScale);
    },
  };
}
