import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import sharp from 'sharp';
import { v3 } from '../spec/index.ts';
import { messageOf } from './errors.ts';
import { defaultCodexHome } from './install.ts';
import { MANIFEST_FILE, SPRITESHEET_FILE } from './manifest.ts';
import type { PetFiles } from './pet-zip.ts';
import { crop } from './raster.ts';
import type { OfficialCheck, OfficialReport } from './report.ts';
import { decodeImage } from './webp.ts';

// macOS용 ChatGPT 앱이 스킬과 파이썬을 두는 기본 위치. 환경 변수로 바꿀 수 있다.
const APP_SKILL = '/Applications/ChatGPT.app/Contents/Resources/skills/skills/.curated/hatch-pet';
const APP_PYTHON = '.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3';

interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

function run(file: string, args: string[]): Promise<RunResult> {
  return new Promise((resolve) => {
    execFile(
      file,
      args,
      {
        timeout: 60_000,
        maxBuffer: 16 * 1024 * 1024,
        // 앱 폴더 안에 __pycache__를 남기지 않는다.
        env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
      },
      (error, stdout, stderr) => {
        const code = error ? (typeof error.code === 'number' ? error.code : 1) : 0;
        resolve({ code, stdout, stderr: stderr || (error && !stdout ? error.message : '') });
      },
    );
  });
}

/** 환경 변수로 위치를 정했으면 다른 곳을 대신 쓰지 않는다. */
function findSkill(): string | null {
  const chosen = process.env.HATCH_PET_DIR;
  const candidates = chosen ? [chosen] : [path.join(defaultCodexHome(), 'skills', 'hatch-pet'), APP_SKILL];
  return candidates.find((dir) => existsSync(path.join(dir, 'scripts', 'validate_atlas.py'))) ?? null;
}

async function findPython(): Promise<string | null> {
  const chosen = process.env.DOT_PETS_PYTHON;
  const candidates = chosen ? [chosen] : [path.join(homedir(), APP_PYTHON), 'python3'];
  for (const python of candidates) {
    if (path.isAbsolute(python) && !existsSync(python)) continue;
    const probe = await run(python, ['-c', 'from PIL import features; raise SystemExit(0 if features.check("webp") else 1)']);
    if (probe.code === 0) return python;
  }
  return null;
}

const lastLine = (value: string) => value.trim().split('\n').at(-1) ?? '';

async function checkAtlas(python: string, scripts: string, sheet: string): Promise<OfficialCheck> {
  const name = 'validate_atlas.py --require-v3';
  const result = await run(python, [path.join(scripts, 'validate_atlas.py'), sheet, '--require-v3']);
  try {
    const report = JSON.parse(result.stdout) as { ok: boolean; errors: string[]; warnings: string[] };
    return {
      name,
      status: report.ok && result.code === 0 ? 'passed' : 'failed',
      detail: report.ok ? '공식 시트 검사를 통과했습니다.' : report.errors.join(' / '),
      warnings: report.warnings,
    };
  } catch {
    return { name, status: 'failed', detail: lastLine(result.stderr) || '결과를 읽을 수 없습니다.', warnings: [] };
  }
}

/** 공식 포장 도구로 임시 폴더에 만들어 본 뒤 우리 결과물과 같은지 비교한다. */
async function checkPackage(python: string, scripts: string, work: string, sheet: string, pet: PetFiles): Promise<OfficialCheck> {
  const name = 'package_pet.py';
  const manifest = JSON.parse(new TextDecoder().decode(pet.entries.get(MANIFEST_FILE))) as Record<string, unknown>;
  const runDir = path.join(work, 'run');
  const destination = path.join(work, 'pets', pet.folder);
  const rows = Array.from({ length: v3.rows }, (_, row) => {
    const action = v3.actions.find((item) => item.row === row);
    return action ? { state: action.id, frames: action.durations.length } : { state: `look-row-${row}`, frames: v3.columns };
  });
  await mkdir(runDir, { recursive: true });
  await writeFile(
    path.join(runDir, 'pet_request.json'),
    JSON.stringify({
      pet_id: manifest.id,
      display_name: manifest.displayName,
      description: manifest.description,
      sprite_version_number: 3,
      gaze_layout: '4x4',
      background_mode: 'native_alpha',
      rows,
    }),
  );
  const result = await run(python, [
    path.join(scripts, 'package_pet.py'), '--run-dir', runDir, '--atlas', sheet, '--destination', destination,
  ]);
  if (result.code !== 0) {
    return { name, status: 'failed', detail: lastLine(result.stderr) || '포장하지 못했습니다.', warnings: [] };
  }
  const packedManifest: unknown = JSON.parse(await readFile(path.join(destination, MANIFEST_FILE), 'utf8'));
  const packedSheet = await readFile(path.join(destination, SPRITESHEET_FILE));
  const same = isDeepStrictEqual(packedManifest, manifest) && packedSheet.equals(pet.entries.get(SPRITESHEET_FILE)!);
  return {
    name,
    status: same ? 'passed' : 'failed',
    detail: same
      ? '공식 도구가 만든 펫 폴더와 매니페스트, 시트가 같습니다.'
      : '공식 도구가 만든 펫 폴더와 내용이 다릅니다.',
    warnings: [],
  };
}

/** 시선 연속성 검사는 11행짜리 중간 시트를 받으므로 앞의 11행만 잘라 넘긴다. */
async function checkContinuity(python: string, scripts: string, work: string, bytes: Uint8Array): Promise<OfficialCheck> {
  const name = 'measure_direction_continuity.py';
  const sheet = await decodeImage(bytes);
  const upper = crop(sheet, 0, 0, sheet.width, 11 * v3.cellHeight);
  const input = path.join(work, 'gaze.png');
  const output = path.join(work, 'continuity.json');
  await sharp(upper.data, { raw: { width: upper.width, height: upper.height, channels: 4 } }).png().toFile(input);
  const result = await run(python, [path.join(scripts, 'measure_direction_continuity.py'), input, '--json-out', output]);
  if (result.code !== 0) {
    return { name, status: 'failed', detail: lastLine(result.stderr) || '측정하지 못했습니다.', warnings: [] };
  }
  const { warnings } = JSON.parse(await readFile(output, 'utf8')) as { warnings: string[] };
  return {
    name,
    status: 'passed',
    detail:
      warnings.length > 0
        ? `측정은 끝났고 눈으로 확인할 곳이 ${warnings.length}군데 있습니다.`
        : '이웃한 시선 사이에 튀는 곳이 없습니다.',
    warnings,
  };
}

/** 공식 hatch-pet 스크립트로 결과물을 확인한다. 도구가 없으면 이유만 알리고 끝낸다. */
export async function runOfficialChecks(pet: PetFiles): Promise<OfficialReport> {
  const skillDir = findSkill();
  if (!skillDir) {
    return { available: false, reason: `hatch-pet 스킬을 찾지 못했습니다${process.env.HATCH_PET_DIR ? `(HATCH_PET_DIR: ${process.env.HATCH_PET_DIR})` : ''}.`, python: null, skillDir, checks: [] };
  }
  const python = await findPython();
  if (!python) {
    return { available: false, reason: `WebP를 읽는 Pillow가 있는 Python을 찾지 못했습니다${process.env.DOT_PETS_PYTHON ? `(DOT_PETS_PYTHON: ${process.env.DOT_PETS_PYTHON})` : ''}.`, python, skillDir, checks: [] };
  }
  const bytes = pet.entries.get(SPRITESHEET_FILE);
  if (!bytes || !pet.entries.has(MANIFEST_FILE)) {
    return { available: false, reason: '확인할 결과물이 빠져 있습니다.', python, skillDir, checks: [] };
  }
  const scripts = path.join(skillDir, 'scripts');
  const work = await mkdtemp(path.join(tmpdir(), 'dot-pets-official-'));
  try {
    const sheet = path.join(work, SPRITESHEET_FILE);
    await writeFile(sheet, bytes);
    const guard = async (name: string, check: () => Promise<OfficialCheck>): Promise<OfficialCheck> => {
      try {
        return existsSync(path.join(scripts, name))
          ? await check()
          : { name, status: 'skipped', detail: '설치된 스킬에 이 도구가 없습니다.', warnings: [] };
      } catch (error) {
        return { name, status: 'failed', detail: messageOf(error), warnings: [] };
      }
    };
    const checks = [
      await guard('validate_atlas.py', () => checkAtlas(python, scripts, sheet)),
      await guard('package_pet.py', () => checkPackage(python, scripts, work, sheet, pet)),
      await guard('measure_direction_continuity.py', () => checkContinuity(python, scripts, work, bytes)),
    ];
    return { available: true, reason: null, python, skillDir, checks };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
