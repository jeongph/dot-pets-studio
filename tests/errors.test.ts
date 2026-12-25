import assert from 'node:assert/strict';
import { cp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { v3 } from '../src/spec/index.ts';
import { copySample, createCli } from './helpers.ts';

test('프레임 템플릿은 빠진 칸을 모두 알려 주고 실패한다', async (t) => {
  const { root, cli, ok } = await createCli(t);
  await ok('new', 'empty', '--template', 'frames');
  await ok('build', 'empty');
  const result = await cli('validate', 'empty', '--json');
  assert.equal(result.code, 1);
  const { issues } = JSON.parse(result.stdout) as { issues: Array<{ code: string }> };
  assert.equal(issues.filter((issue) => issue.code === 'frame-missing').length, v3.cells.length - 1);
  assert.equal(issues.filter((issue) => issue.code === 'neutral-missing').length, 1);
  assert.equal((await cli('pack', 'empty')).code, 1);
  await assert.rejects(readdir(path.join(root, 'dist')));
});

test('이름이 틀린 프레임과 크기가 다른 프레임을 알려 준다', async (t) => {
  const { root, cli, ok } = await createCli(t);
  await copySample(root);
  await ok('build', 'ttoki');
  await ok('unpack', 'ttoki', '--out', 'frames');
  await cp(path.join(root, 'frames/idle/0.png'), path.join(root, 'frames/idle/4.png'));
  await ok('import', 'extra', '--from', 'frames');
  await ok('build', 'extra');
  assert.match(await ok('validate', 'extra'), /쓰지 않은 프레임: idle\/4/);
  const config = path.join(root, 'characters/extra/character.json');
  await writeFile(config, (await readFile(config, 'utf8')).replace('"pixelScale": 1', '"pixelScale": 4'));
  const wrong = await cli('build', 'extra');
  assert.equal(wrong.code, 1);
  assert.match(wrong.stderr, /48×52픽셀이어야 하는데 192×208픽셀/);
});

test('잘못된 설정은 고칠 곳을 알려 준다', async (t) => {
  const { root, cli, ok } = await createCli(t);
  await ok('new', 'bad');
  const file = path.join(root, 'characters/bad/character.json');
  const config = JSON.parse(await readFile(file, 'utf8'));
  const attempt = async (change: object) => {
    await writeFile(file, JSON.stringify({ ...config, ...change }));
    const result = await cli('build', 'bad');
    assert.equal(result.code, 1);
    return result.stderr;
  };
  assert.match(await attempt({ id: 'other' }), /폴더 이름\(bad\)이 다릅니다/);
  assert.match(await attempt({ specVersion: 2 }), /specVersion은 3/);
  assert.match(await attempt({ source: { type: 'draw', entry: '../ttoki/draw.ts' } }), /폴더 밖/);
  assert.match(await attempt({ source: { type: 'magic' } }), /source는/);
  await writeFile(file, JSON.stringify(config));
  await rm(path.join(root, 'characters/bad/draw.ts'));
  assert.match((await cli('build', 'bad')).stderr, /그리기 코드가 없습니다/);
});
