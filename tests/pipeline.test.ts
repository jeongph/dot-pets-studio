import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { decodeImage } from '../src/studio/webp.ts';
import { copySample, createCli, projectRoot } from './helpers.ts';

test('샘플을 코드로 만들고, ZIP과 프레임으로 다시 가져와도 같은 검사와 같은 그림을 얻는다', async (t) => {
  const { root, ok, sheet } = await createCli(t);
  await copySample(root);
  await ok('release', 'ttoki');
  const report = async (id: string) => JSON.parse(await ok('validate', id, '--json'));
  const original = await report('ttoki');
  assert.deepEqual(original.issues, [], '샘플은 오류와 경고가 없다');
  // 공통 그리기 코드를 고쳤을 때 이미 나눠 준 그림이 달라지지 않았는지 본다.
  const committed = await decodeImage(await readFile(path.join(projectRoot, 'characters/ttoki/versions/v3/spritesheet.webp')));
  assert.ok(Buffer.from((await decodeImage(await sheet('ttoki'))).data).equals(Buffer.from(committed.data)), '저장소의 샘플과 픽셀까지 같다');

  await ok('import', 'from-zip', '--from', 'dist/ttoki-v3.zip');
  await ok('release', 'from-zip');
  assert.ok((await sheet('from-zip')).equals(await sheet('ttoki')));
  assert.deepEqual(await report('from-zip'), original);
  const config = JSON.parse(await readFile(path.join(root, 'characters/from-zip/character.json'), 'utf8'));
  assert.equal(config.displayName, '똑이', '이름과 설명도 가져온다');

  await ok('unpack', 'ttoki', '--out', 'frames');
  assert.equal((await readdir(path.join(root, 'frames'), { recursive: true })).filter((name) => name.endsWith('.png')).length, 77);
  await ok('import', 'from-frames', '--from', 'frames', '--name', '프레임으로 만든 똑이');
  await ok('release', 'from-frames');
  assert.deepEqual((await report('from-frames')).issues, []);
  const [a, b] = await Promise.all([decodeImage(await sheet('ttoki')), decodeImage(await sheet('from-frames'))]);
  assert.ok(Buffer.from(a.data).equals(Buffer.from(b.data)), '픽셀까지 같다');
});

test('공통 코드를 고치지 않고 템플릿만으로 새 캐릭터를 내보내고 설치한다', async (t) => {
  const { root, cli, ok } = await createCli(t);
  await ok('new', 'my-pet', '--name', '내 펫');
  assert.match(await ok('release', 'my-pet'), /통과 \(오류 0개, 확인할 점 0개\)/);
  assert.match(await ok('list'), /my-pet\t내 펫\t코드로 그리기\t빌드됨\tZIP 있음/);
  await ok('install', 'my-pet');
  assert.deepEqual((await readdir(path.join(root, 'codex/pets/my-pet'))).sort(), ['pet.json', 'spritesheet.webp']);
  const again = await cli('install', 'my-pet');
  assert.equal(again.code, 1);
  assert.match(again.stderr, /이미 있는 펫/);
  assert.equal((await cli('new', 'my-pet')).code, 1, '있는 캐릭터를 덮어쓰지 않는다');
});
