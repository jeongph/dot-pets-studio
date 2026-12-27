import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { TestContext } from 'node:test';
import { chromium, type Browser } from 'playwright-core';
import { v3 } from '../src/spec/index.ts';
import { createManifest, serializeManifest, type PetManifest } from '../src/studio/manifest.ts';
import { textEntry, type PetFiles } from '../src/studio/pet-zip.ts';
import { createImage, type RgbaImage } from '../src/studio/raster.ts';
import { encodeLosslessWebp } from '../src/studio/webp.ts';

export const projectRoot = path.resolve(import.meta.dirname, '..');

/** 컴퓨터에 설치된 Chrome을 띄운다. 없으면 null을 돌려주어 건너뛰게 하지만, 배포를 막아야 하는 CI에서는 실패로 본다. */
export async function launchChrome(): Promise<Browser | null> {
  try {
    return await chromium.launch({ channel: 'chrome', headless: true });
  } catch (error) {
    if (!process.env.CI && error instanceof Error && error.message.includes('is not found')) return null;
    throw error;
  }
}

export async function temporaryDir(t: TestContext): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'dot-pets-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

export function fillRect(
  image: RgbaImage,
  x: number,
  y: number,
  width: number,
  height: number,
  color: readonly [number, number, number, number],
): void {
  for (let row = y; row < y + height; row += 1) {
    for (let col = x; col < x + width; col += 1) image.data.set(color, (row * image.width + col) * 4);
  }
}

/** 칸 안에서 시작하는 사각형을 칠한다. */
export function fillCell(
  image: RgbaImage,
  row: number,
  col: number,
  [x, y, width, height]: readonly [number, number, number, number],
  color: readonly [number, number, number, number] = [200, 80, 60, 255],
): void {
  fillRect(image, col * v3.cellWidth + x, row * v3.cellHeight + y, width, height, color);
}

export function clearCell(image: RgbaImage, row: number, col: number): void {
  fillCell(image, row, col, [0, 0, v3.cellWidth, v3.cellHeight], [0, 0, 0, 0]);
}

/** 모든 칸의 그림이 서로 다른 정상 시트 */
export function validSheet(): RgbaImage {
  const sheet = createImage(v3.width, v3.height);
  v3.cells.forEach((cell, i) => {
    fillCell(sheet, cell.row, cell.col, [40, 40, 100, 120], [30 + i * 3, 120, 200 - i * 2, 255]);
  });
  return sheet;
}

export const manifest: PetManifest = createManifest({
  id: 'tester',
  displayName: '시험용',
  description: '검사에 쓰는 펫',
  specVersion: 3,
});

export async function petFiles(sheet: RgbaImage | Uint8Array, overrides: Partial<Record<keyof PetManifest, unknown>> = {}): Promise<PetFiles> {
  const bytes = sheet instanceof Uint8Array ? sheet : await encodeLosslessWebp(sheet);
  return {
    folder: 'tester',
    entries: new Map([
      ['pet.json', textEntry(serializeManifest({ ...manifest, ...overrides } as PetManifest))],
      ['spritesheet.webp', bytes],
    ]),
  };
}

/** 시트 한 장을 가져오는 캐릭터를 임시 작업 폴더에 만든다. */
export async function writeAtlasCharacter(root: string, id: string, bytes: Uint8Array): Promise<void> {
  const dir = path.join(root, 'characters', id);
  await mkdir(path.join(dir, 'source'), { recursive: true });
  await writeFile(path.join(dir, 'source', 'sheet.webp'), bytes);
  await writeFile(
    path.join(dir, 'character.json'),
    JSON.stringify({
      id,
      displayName: id,
      description: '시험용 캐릭터',
      specVersion: 3,
      source: { type: 'import', format: 'atlas', path: 'source/sheet.webp' },
    }),
  );
}

interface CliResult {
  code: number;
  stdout: string;
  stderr: string;
}

/** 실제 명령을 임시 작업 폴더에서 실행한다. */
export async function createCli(t: TestContext, extraEnv: NodeJS.ProcessEnv = {}) {
  const root = await temporaryDir(t);
  const cli = (...args: string[]) =>
    new Promise<CliResult>((resolve) => {
      execFile(
        process.execPath,
        ['--disable-warning=ExperimentalWarning', path.join(projectRoot, 'src/studio/cli.ts'), ...args],
        { cwd: root, env: { ...process.env, DOT_PETS_ROOT: root, CODEX_HOME: path.join(root, 'codex'), ...extraEnv } },
        (error, stdout, stderr) => resolve({ code: error ? Number(error.code) : 0, stdout, stderr }),
      );
    });
  const ok = async (...args: string[]) => {
    const result = await cli(...args);
    assert.equal(result.code, 0, `${args.join(' ')}\n${result.stdout}${result.stderr}`);
    return result.stdout;
  };
  const sheet = (id: string) => readFile(path.join(root, 'characters', id, 'versions', 'v3', 'spritesheet.webp'));
  return { root, cli, ok, sheet };
}

/** 샘플의 원본만 복사한다. 결과물은 테스트가 직접 빌드한다. */
export const copySample = (root: string) =>
  cp(path.join(projectRoot, 'characters/ttoki'), path.join(root, 'characters/ttoki'), {
    recursive: true,
    filter: (file) => path.basename(file) !== 'versions',
  });
