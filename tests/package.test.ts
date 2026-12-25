import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { unzipSync, zipSync } from 'fflate';
import { buildCharacter } from '../src/studio/build.ts';
import { Workspace } from '../src/studio/character.ts';
import { defaultCodexHome, installPet } from '../src/studio/install.ts';
import { unpackPetZip } from '../src/studio/pet-zip.ts';
import { inspectPet, packCharacter, readPet, summarizeAll } from '../src/studio/studio.ts';
import { encodeLosslessWebp } from '../src/studio/webp.ts';
import { clearCell, petFiles, temporaryDir, validSheet, writeAtlasCharacter } from './helpers.ts';

const run = promisify(execFile);

test('ZIP에는 <id>/pet.json과 <id>/spritesheet.webp만 들어 있다', async (t) => {
  const root = await temporaryDir(t);
  const sheet = await encodeLosslessWebp(validSheet());
  await writeAtlasCharacter(root, 'packed', sheet);
  const workspace = new Workspace(root);
  await buildCharacter(workspace, await workspace.load('packed'));
  const result = await packCharacter(workspace, 'packed');

  assert.equal(result.path, path.join(root, 'dist', 'packed-v3.zip'));
  const zip = await readFile(result.path);
  const files = unzipSync(zip);
  assert.deepEqual(Object.keys(files), ['packed/pet.json', 'packed/spritesheet.webp']);
  assert.deepEqual(JSON.parse(new TextDecoder().decode(files['packed/pet.json'])), {
    id: 'packed',
    displayName: 'packed',
    description: '시험용 캐릭터',
    spriteVersionNumber: 3,
    spritesheetPath: 'spritesheet.webp',
  });
  assert.ok(Buffer.from(files['packed/spritesheet.webp']!).equals(sheet), '무손실 WebP는 바이트까지 그대로 담는다');

  await packCharacter(workspace, 'packed');
  assert.ok((await readFile(result.path)).equals(zip), '같은 내용이면 ZIP도 같다');

  // 시스템의 압축 도구로도 풀리는지 본다.
  const out = path.join(root, 'out');
  await run('unzip', ['-q', result.path, '-d', out]);
  assert.deepEqual((await readdir(path.join(out, 'packed'))).sort(), ['pet.json', 'spritesheet.webp']);
});

test('검사를 통과하지 못하면 ZIP을 만들지 않는다', async (t) => {
  const root = await temporaryDir(t);
  const sheet = validSheet();
  clearCell(sheet, 0, 0);
  await writeAtlasCharacter(root, 'broken', await encodeLosslessWebp(sheet));
  const workspace = new Workspace(root);
  await buildCharacter(workspace, await workspace.load('broken'));
  await assert.rejects(packCharacter(workspace, 'broken'), /통과하지 못해.*\n- 쉬기 1번째 프레임이 비어 있습니다\(0행 0열/);
  assert.equal(existsSync(path.join(root, 'dist')), false);
});

test('빌드한 뒤 원본이 바뀌면 다시 빌드할 때까지 내보내지 않는다', async (t) => {
  const root = await temporaryDir(t);
  await writeAtlasCharacter(root, 'stale', await encodeLosslessWebp(validSheet()));
  const workspace = new Workspace(root);
  await buildCharacter(workspace, await workspace.load('stale'));
  const file = path.join(root, 'characters', 'stale', 'character.json');
  await writeFile(file, (await readFile(file, 'utf8')).replace('시험용 캐릭터', '바뀐 설명'));
  await assert.rejects(packCharacter(workspace, 'stale'), /다시 빌드/);
});

test('내보낸 ZIP은 빌드본이 아니라 ZIP 안의 파일을 읽어 검사한다', async (t) => {
  const root = await temporaryDir(t);
  await writeAtlasCharacter(root, 'zipped', await encodeLosslessWebp(validSheet()));
  const workspace = new Workspace(root);
  await buildCharacter(workspace, await workspace.load('zipped'));
  const { path: file } = await packCharacter(workspace, 'zipped');

  const damaged = validSheet();
  clearCell(damaged, 2, 1);
  const files = unzipSync(await readFile(file));
  const sheet = await encodeLosslessWebp(damaged);
  await writeFile(file, zipSync({ ...files, 'zipped/spritesheet.webp': sheet }));

  assert.ok(Buffer.from((await readPet(workspace, 'zipped', 'zip')).entries.get('spritesheet.webp')!).equals(sheet));
  assert.deepEqual((await inspectPet(workspace, 'zipped', 'zip')).issues.map((issue) => issue.code), ['frame-missing']);
  assert.deepEqual((await inspectPet(workspace, 'zipped', 'build')).issues, []);
  assert.equal((await summarizeAll(workspace))[0]?.zip?.matchesBuild, false);
});

test('빌드한 뒤 손으로 고친 결과물과 빌드 기록이 없는 결과물은 내보내지 않는다', async (t) => {
  const root = await temporaryDir(t);
  await writeAtlasCharacter(root, 'edited', await encodeLosslessWebp(validSheet()));
  const workspace = new Workspace(root);
  const version = path.join(root, 'characters', 'edited', 'versions', 'v3');
  await buildCharacter(workspace, await workspace.load('edited'));
  const manifest = path.join(version, 'pet.json');
  await writeFile(manifest, (await readFile(manifest, 'utf8')).replace('시험용 캐릭터', '손으로 고친 설명'));
  await assert.rejects(packCharacter(workspace, 'edited'), /결과물 파일이 바뀌었습니다/);

  await buildCharacter(workspace, await workspace.load('edited'));
  await rm(path.join(version, 'build.json'));
  await assert.rejects(packCharacter(workspace, 'edited'), /build\.json이 없어/);
});

test('폴더 밖으로 나가거나 구조가 다른 ZIP은 읽지 않는다', () => {
  const data = new Uint8Array([1]);
  assert.throws(() => unpackPetZip(zipSync({ '../pet.json': data })), /형식이 아닙니다/);
  assert.throws(() => unpackPetZip(zipSync({ 'a/b/pet.json': data })), /형식이 아닙니다/);
  assert.throws(() => unpackPetZip(zipSync({ 'pet.json': data })), /형식이 아닙니다/);
  assert.throws(() => unpackPetZip(zipSync({ 'a/pet.json': data, 'b/pet.json': data })), /하나만/);
  assert.throws(() => unpackPetZip(data), /ZIP을 읽을 수 없습니다/);
});

test('설치하면 pets/<id>에 두 파일만 놓이고 기존 펫은 덮어쓰지 않는다', async (t) => {
  const home = await temporaryDir(t);
  const pet = await petFiles(validSheet());
  const destination = await installPet(pet, home);
  assert.equal(destination, path.join(home, 'pets', 'tester'));
  assert.deepEqual((await readdir(destination)).sort(), ['pet.json', 'spritesheet.webp']);

  const mine = path.join(home, 'pets', 'mine');
  await mkdir(mine);
  await writeFile(path.join(mine, 'pet.json'), '원래 있던 펫');
  await assert.rejects(installPet(pet, home, 'mine'), /이미 있는 펫/);
  await assert.rejects(installPet(pet, home), /이미 있는 펫/);
  assert.equal(await readFile(path.join(mine, 'pet.json'), 'utf8'), '원래 있던 펫');
  assert.deepEqual((await readdir(path.join(home, 'pets'))).sort(), ['mine', 'tester'], '임시 폴더를 남기지 않는다');

  const renamed = await installPet(pet, home, 'tester-2');
  assert.equal(JSON.parse(await readFile(path.join(renamed, 'pet.json'), 'utf8')).id, 'tester-2');
  await assert.rejects(installPet(pet, home, '../escape'), /id는/);
});

test('기본 설치 위치는 CODEX_HOME을 따르고 없으면 ~/.codex다', () => {
  assert.equal(defaultCodexHome({ CODEX_HOME: '/custom/codex' }), '/custom/codex');
  assert.match(defaultCodexHome({}), /\/\.codex$/);
});

test('설치하다 실패하면 만들던 폴더를 되돌린다', async (t) => {
  const home = await temporaryDir(t);
  const pet = await petFiles(validSheet());
  // 시트를 옮긴 다음 단계에서만 실패하게 한다.
  const real = fs.rename;
  let calls = 0;
  t.mock.method(fs, 'rename', async (from: string, to: string) => {
    calls += 1;
    if (calls === 2) throw new Error('옮기지 못함');
    return real(from, to);
  });
  syncBuiltinESMExports();
  t.after(() => {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  });
  await assert.rejects(installPet(pet, home), /옮기지 못함/);
  assert.equal(calls, 2);
  assert.deepEqual(await readdir(path.join(home, 'pets')), []);
});

test('설치를 준비하는 동안에는 앱이 펫으로 읽을 pet.json을 만들지 않는다', async (t) => {
  const home = await temporaryDir(t);
  const real = fs.rename;
  const seen: string[][] = [];
  t.mock.method(fs, 'rename', async (from: string, to: string) => {
    seen.push((await readdir(path.join(home, 'pets'), { recursive: true })).filter((name) => path.basename(name) === 'pet.json'));
    return real(from, to);
  });
  syncBuiltinESMExports();
  t.after(() => {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  });
  await installPet(await petFiles(validSheet()), home);
  assert.deepEqual(seen, [[], []]);
});
