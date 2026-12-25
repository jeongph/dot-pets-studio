import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chmod, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { encodeLosslessWebp } from '../src/studio/webp.ts';
import { createCli, validSheet, writeAtlasCharacter } from './helpers.ts';

test('npm이 옵션을 가져가면 엉뚱한 곳에 설치하지 않고 멈춘다', async (t) => {
  const { root, cli } = await createCli(t, { npm_lifecycle_event: 'pet', npm_config_codex_home: 'true' });
  await writeAtlasCharacter(root, 'plain', await encodeLosslessWebp(validSheet()));
  const swallowed = await cli('install', 'plain');
  assert.equal(swallowed.code, 1);
  assert.match(swallowed.stderr, /npm이 옵션을 가져가.*npm run pet -- /);
  const leftover = await cli('install', 'plain', '/somewhere', '--codex-home', 'x');
  assert.match(leftover.stderr, /알 수 없는 값이 있습니다: \/somewhere/);
  assert.match((await cli('list', '--nope')).stderr, /--nope[\s\S]*사용법/);
  await assert.rejects(readdir(path.join(root, 'codex')));
});

test('지금 빌드와 다른 이전 ZIP은 설치하지 않는다', async (t) => {
  const { root, cli, ok } = await createCli(t);
  await writeAtlasCharacter(root, 'older', await encodeLosslessWebp(validSheet()));
  await ok('release', 'older');
  const file = path.join(root, 'characters/older/character.json');
  await writeFile(file, (await readFile(file, 'utf8')).replace('시험용 캐릭터', '새 설명'));
  await ok('build', 'older');
  assert.match(await ok('list'), /older\t.*이전 ZIP/);
  assert.match((await cli('install', 'older')).stderr, /지금 빌드와 다른 이전 내용.*pet release older/);
  await assert.rejects(readdir(path.join(root, 'codex')));
});

test('가져오기에 실패하면 반쪽 캐릭터를 남기지 않고, 원인이 된 파일을 알려 준다', async (t) => {
  const { root, cli, ok } = await createCli(t);
  await mkdir(path.join(root, 'bad'));
  await writeFile(path.join(root, 'bad/pet.json'), 'null');
  assert.match((await cli('import', 'half', '--from', 'bad')).stderr, /pet\.json을 읽을 수 없습니다: 객체가 아닙니다/);
  assert.equal(existsSync(path.join(root, 'characters/half')), false);

  await mkdir(path.join(root, 'frames/idle/dir.png'), { recursive: true });
  await writeFile(path.join(root, 'frames/idle/0.png'), 'PNG가 아님');
  await ok('import', 'half', '--from', 'frames');
  assert.match((await cli('build', 'half')).stderr, /프레임을 읽을 수 없습니다\(source\/frames\/idle\/0\.png\)/);
});

test('복사하다 실패하면 만들던 캐릭터 폴더를 지운다', { skip: process.getuid?.() === 0 && 'root는 모든 파일을 읽을 수 있다' }, async (t) => {
  const { root, cli } = await createCli(t);
  await mkdir(path.join(root, 'frames/idle'), { recursive: true });
  await writeFile(path.join(root, 'frames/idle/0.png'), 'x');
  await chmod(path.join(root, 'frames/idle/0.png'), 0o000);
  assert.equal((await cli('import', 'half', '--from', 'frames')).code, 1);
  assert.deepEqual(await readdir(path.join(root, 'characters')), []);
});

test('.npmrc에 json이나 all이 있어도 명령을 쓸 수 있다', async (t) => {
  const { root, ok } = await createCli(t, { npm_lifecycle_event: 'pet', npm_config_json: 'true', npm_config_all: 'true' });
  await writeAtlasCharacter(root, 'plain', await encodeLosslessWebp(validSheet()));
  await ok('build', 'plain');
  assert.equal(JSON.parse(await ok('validate', 'plain')).ok, true);
});

test('캐릭터 파일을 고친 뒤 다시 내보내지 않았으면 설치하지 않는다', async (t) => {
  const { root, cli, ok } = await createCli(t);
  await writeAtlasCharacter(root, 'changed', await encodeLosslessWebp(validSheet()));
  await ok('release', 'changed');
  const file = path.join(root, 'characters/changed/character.json');
  await writeFile(file, (await readFile(file, 'utf8')).replace('시험용 캐릭터', '새 설명'));
  assert.match((await cli('install', 'changed')).stderr, /캐릭터 파일이 바뀌었습니다.*pet release changed/);
  await assert.rejects(readdir(path.join(root, 'codex')));
});

test('참고 이미지는 볼 때마다 다시 확인하고 빌드를 막지 않는다', async (t) => {
  const { root, ok } = await createCli(t);
  await writeAtlasCharacter(root, 'refs', await encodeLosslessWebp(validSheet()));
  const file = path.join(root, 'characters/refs/character.json');
  const config = JSON.parse(await readFile(file, 'utf8'));
  await writeFile(file, JSON.stringify({ ...config, references: ['references/a.png', '../outside.png'] }));
  await ok('release', 'refs');
  assert.match(await ok('validate', 'refs'), /없습니다: "references\/a\.png", "\.\.\/outside\.png"/);
  await mkdir(path.join(root, 'characters/refs/references'));
  await writeFile(path.join(root, 'characters/refs/references/a.png'), 'x');
  assert.match(await ok('validate', 'refs'), /없습니다: "\.\.\/outside\.png"/);
});

test('비동기 그리기 함수도 끝까지 기다린다', async (t) => {
  const { root, ok } = await createCli(t);
  await ok('new', 'later');
  const file = path.join(root, 'characters/later/draw.ts');
  const code = (await readFile(file, 'utf8')).replace('export default function draw(', 'function paint(');
  await writeFile(
    file,
    `${code}\nexport default async function draw(input: DrawInput): Promise<void> {\n  await new Promise((resolve) => setImmediate(resolve));\n  paint(input);\n}\n`,
  );
  await ok('release', 'later');
});

test('macOS가 압축한 ZIP도 가져온다', async (t) => {
  const { root, ok } = await createCli(t);
  const manifest = { id: 'mac', displayName: '맥', description: '설명', spriteVersionNumber: 3, spritesheetPath: 'spritesheet.webp' };
  await writeFile(
    path.join(root, 'mac.zip'),
    zipSync({
      'mac/pet.json': strToU8(JSON.stringify(manifest)),
      'mac/spritesheet.webp': await encodeLosslessWebp(validSheet()),
      'mac/.DS_Store': new Uint8Array([0]),
      '__MACOSX/mac/._pet.json': new Uint8Array([0]),
    }),
  );
  await ok('import', 'mac', '--from', 'mac.zip');
  await ok('release', 'mac');
});

test('모두 빌드할 때 하나가 잘못돼도 나머지는 빌드한다', async (t) => {
  const { root, cli } = await createCli(t);
  await writeAtlasCharacter(root, 'good', await encodeLosslessWebp(validSheet()));
  await mkdir(path.join(root, 'characters/a-broken'));
  await writeFile(path.join(root, 'characters/a-broken/character.json'), '{');
  const result = await cli('build', '--all');
  assert.equal(result.code, 1);
  assert.match(result.stderr, /a-broken: /);
  assert.ok(existsSync(path.join(root, 'characters/good/versions/v3/spritesheet.webp')));
});
