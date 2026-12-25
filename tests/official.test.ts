import assert from 'node:assert/strict';
import { chmod, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import { runOfficialChecks } from '../src/studio/official.ts';
import { petFiles, temporaryDir, validSheet } from './helpers.ts';

/** 공식 도구가 없는 컴퓨터에서도 돌도록, 같은 인자를 받는 가짜 스킬과 파이썬을 쓴다. */
async function fakeTools(t: TestContext, options: { displayName?: string; atlasErrors?: string[] } = {}): Promise<void> {
  const dir = await temporaryDir(t);
  await mkdir(path.join(dir, 'scripts'));
  for (const name of ['validate_atlas.py', 'package_pet.py', 'measure_direction_continuity.py']) {
    await writeFile(path.join(dir, 'scripts', name), '');
  }
  const python = path.join(dir, 'python');
  await writeFile(
    python,
    `#!${process.execPath}
const fs = require('node:fs');
const path = require('node:path');
const [script, ...args] = process.argv.slice(2);
const option = (name) => args[args.indexOf(name) + 1];
const errors = ${JSON.stringify(options.atlasErrors ?? [])};
if (script.endsWith('validate_atlas.py')) {
  console.log(JSON.stringify({ ok: errors.length === 0, errors, warnings: [] }));
  process.exit(errors.length === 0 ? 0 : 1);
}
if (script.endsWith('package_pet.py')) {
  const request = JSON.parse(fs.readFileSync(path.join(option('--run-dir'), 'pet_request.json'), 'utf8'));
  const out = option('--destination');
  fs.mkdirSync(out, { recursive: true });
  fs.copyFileSync(option('--atlas'), path.join(out, 'spritesheet.webp'));
  fs.writeFileSync(path.join(out, 'pet.json'), JSON.stringify({
    id: request.pet_id, displayName: ${JSON.stringify(options.displayName ?? null)} ?? request.display_name,
    description: request.description, spriteVersionNumber: 3, spritesheetPath: 'spritesheet.webp',
  }));
}
if (script.endsWith('measure_direction_continuity.py')) {
  fs.writeFileSync(option('--json-out'), JSON.stringify({ warnings: ['045: 확인'] }));
}
`,
  );
  await chmod(python, 0o755);
  const before = { skill: process.env.HATCH_PET_DIR, python: process.env.DOT_PETS_PYTHON };
  process.env.HATCH_PET_DIR = dir;
  process.env.DOT_PETS_PYTHON = python;
  t.after(() => {
    if (before.skill === undefined) delete process.env.HATCH_PET_DIR;
    else process.env.HATCH_PET_DIR = before.skill;
    if (before.python === undefined) delete process.env.DOT_PETS_PYTHON;
    else process.env.DOT_PETS_PYTHON = before.python;
  });
}

test('공식 도구의 결과를 그대로 전한다', async (t) => {
  await fakeTools(t);
  const report = await runOfficialChecks(await petFiles(validSheet()));
  assert.deepEqual(report.checks.map((check) => check.status), ['passed', 'passed', 'passed']);
  assert.deepEqual(report.checks[2]!.warnings, ['045: 확인']);
});

test('공식 도구가 떨어뜨리거나 다르게 포장하면 실패로 알린다', async (t) => {
  await fakeTools(t, { displayName: '다른 이름', atlasErrors: ['네 모서리'] });
  const { checks } = await runOfficialChecks(await petFiles(validSheet()));
  assert.deepEqual(checks.map((check) => check.status), ['failed', 'failed', 'passed']);
  assert.equal(checks[0]!.detail, '네 모서리');
  assert.match(checks[1]!.detail, /내용이 다릅니다/);
});

test('정해 준 위치에 공식 도구가 없으면 다른 것을 쓰지 않고 건너뛴다', async (t) => {
  await fakeTools(t);
  process.env.HATCH_PET_DIR = '/nowhere/hatch-pet';
  const report = await runOfficialChecks(await petFiles(validSheet()));
  assert.equal(report.available, false);
  assert.match(report.reason ?? '', /\/nowhere\/hatch-pet/);
  assert.deepEqual(report.checks, []);
});

test('정해 준 파이썬이 없으면 다른 파이썬을 쓰지 않고 건너뛴다', async (t) => {
  await fakeTools(t);
  process.env.DOT_PETS_PYTHON = '/nowhere/python3';
  const report = await runOfficialChecks(await petFiles(validSheet()));
  assert.equal(report.available, false);
  assert.match(report.reason ?? '', /\/nowhere\/python3/);
});
