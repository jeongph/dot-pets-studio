import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { v3 } from '../src/spec/index.ts';
import { createImage, paste, type RgbaImage } from '../src/studio/raster.ts';
import type { Issue } from '../src/studio/report.ts';
import { validatePet } from '../src/studio/validate.ts';
import { clearCell, fillCell, petFiles, validSheet } from './helpers.ts';

const inspect = async (sheet: RgbaImage | Uint8Array, overrides = {}) => validatePet(await petFiles(sheet, overrides), 3, 'tester');
const find = (issues: Issue[], code: string) => issues.filter((issue) => issue.code === code);
const raw = (image: RgbaImage) => sharp(image.data, { raw: { width: image.width, height: image.height, channels: 4 } });

test('정상 시트는 오류와 경고 없이 통과한다', async () => {
  const report = await inspect(validSheet());
  assert.deepEqual(report.issues, []);
  assert.equal(report.ok, true);
  assert.deepEqual([report.sheet?.width, report.sheet?.height, report.sheet?.lossless], [1536, 3536, true]);
});

test('크기가 다르면 어떤 규격의 크기인지 알려 준다', async () => {
  const report = await inspect(createImage(1536, 1872));
  assert.equal(report.ok, false);
  assert.match(find(report.issues, 'wrong-size')[0]!.message, /1536×1872.*1536×3536.*웹 업로드용/);
});

test('알파 채널이 없으면 실패한다', async () => {
  const opaque = await raw(validSheet()).flatten({ background: '#fff' }).webp({ lossless: true }).toBuffer();
  const report = await inspect(opaque);
  assert.equal(report.ok, false);
  assert.equal(find(report.issues, 'no-alpha').length, 1);
});

test('손실 압축과 WebP가 아닌 파일을 거절한다', async () => {
  const lossy = await inspect(await raw(validSheet()).webp({ quality: 80 }).toBuffer());
  assert.equal(find(lossy.issues, 'lossy-sheet').length, 1);
  assert.equal(lossy.ok, false);
  const png = await inspect(await raw(validSheet()).png().toBuffer());
  assert.equal(find(png.issues, 'not-webp').length, 1);
  assert.equal(png.ok, false);
  const broken = await inspect(new Uint8Array([1, 2, 3]));
  assert.equal(find(broken.issues, 'unreadable-sheet').length, 1);
});

test('빠진 필수 프레임을 동작과 좌표로 알려 준다', async () => {
  const sheet = validSheet();
  clearCell(sheet, 13, 2);
  clearCell(sheet, 10, 5);
  const report = await inspect(sheet);
  const missing = find(report.issues, 'frame-missing');
  assert.deepEqual(missing.map(({ action, row, col }) => ({ action, row, col })), [
    { action: 'up-right', row: 13, col: 2 },
    { action: 'gaze', row: 10, col: 5 },
  ]);
  assert.deepEqual(missing[0]!.box, { x: 384, y: 2704, width: 192, height: 208 });
  assert.equal(report.ok, false);
});

test('미사용 칸은 흐린 픽셀 하나도 허용하지 않는다', async () => {
  const sheet = validSheet();
  fillCell(sheet, 3, 5, [7, 9, 1, 1], [10, 20, 30, 1]);
  const [issue] = find((await inspect(sheet)).issues, 'unused-cell-painted');
  assert.equal(issue?.severity, 'error');
  assert.deepEqual([issue?.row, issue?.col], [3, 5]);
  assert.deepEqual(issue?.box, { x: 5 * 192 + 7, y: 3 * 208 + 9, width: 1, height: 1 });
});

test('중립 시선이 다른 칸에 있으면 실제 위치를 알려 준다', async () => {
  const sheet = validSheet();
  clearCell(sheet, 0, 6);
  fillCell(sheet, 0, 4, [40, 40, 100, 120]);
  const { issues, ok } = await inspect(sheet);
  assert.equal(ok, false);
  assert.match(find(issues, 'neutral-missing')[0]!.message, /0행 6열.*4열에 그림/);
  assert.equal(find(issues, 'unused-cell-painted')[0]!.col, 4);
});

test('가장자리에 닿은 그림은 방향과 시트 좌표를 붙여 경고한다', async () => {
  const sheet = validSheet();
  fillCell(sheet, 4, 1, [150, 60, 42, 20]);
  const report = await inspect(sheet);
  const [issue] = find(report.issues, 'edge-contact');
  assert.equal(report.ok, true, '경고는 내보내기를 막지 않는다');
  assert.equal(issue?.action, 'jumping');
  assert.match(issue!.message, /오른쪽 가장자리/);
  assert.deepEqual(issue?.box, { x: 383, y: 892, width: 1, height: 20 });
});

test('반복 프레임과 거의 같은 프레임을 좌표와 함께 의심한다', async () => {
  const sheet = validSheet();
  const cellImage = (color: readonly [number, number, number, number]) => {
    const cell = createImage(v3.cellWidth, v3.cellHeight);
    for (let i = 0; i < 80 * 80; i += 1) cell.data.set(color, ((50 + Math.floor(i / 80)) * v3.cellWidth + 50 + (i % 80)) * 4);
    return cell;
  };
  const same = cellImage([1, 2, 3, 255]);
  paste(sheet, same, 0, 7 * 208);
  paste(sheet, same, 2 * 192, 7 * 208);
  const almost = cellImage([1, 2, 3, 255]);
  almost.data.set([9, 9, 9, 255], (60 * v3.cellWidth + 60) * 4);
  paste(sheet, almost, 3 * 192, 7 * 208);
  const repeated = find((await inspect(sheet)).issues, 'repeated-frame');
  assert.deepEqual(repeated.map((issue) => [issue.action, issue.row, issue.col]), [
    ['running', 7, 2],
    ['running', 7, 3],
  ]);
  assert.match(repeated[0]!.message, /작업 중.*7행 0열과 7행 2열의 그림이 똑같습니다/);
  assert.match(repeated[1]!.message, /거의 같습니다\(다른 픽셀 1개\)/);
});

test('칸을 거의 다 채운 그림은 배경이 남은 것으로 본다', async () => {
  const sheet = validSheet();
  fillCell(sheet, 6, 0, [0, 0, 192, 208]);
  const report = await inspect(sheet);
  assert.equal(find(report.issues, 'opaque-background')[0]!.action, 'waiting');
  assert.equal(report.ok, false);
});

test('투명한 픽셀에 남은 색을 오류로 본다', async () => {
  const sheet = validSheet();
  sheet.data.set([255, 0, 0, 0], (5 * sheet.width + 900) * 4);
  const bytes = await raw(sheet).webp({ lossless: true, exact: true }).toBuffer();
  const report = await inspect(bytes);
  assert.match(find(report.issues, 'hidden-color')[0]!.message, /1개.*x 900, y 5/);
});

test('매니페스트와 실제 파일이 어긋나면 실패한다', async () => {
  const sheet = validSheet();
  const codes = async (overrides: object) => (await inspect(sheet, overrides)).issues.map((issue) => issue.code);
  assert.deepEqual(await codes({ id: 'other' }), ['manifest-id']);
  assert.deepEqual(await codes({ displayName: ' ' }), ['manifest-field']);
  assert.deepEqual(await codes({ spriteVersionNumber: 2 }), ['manifest-version']);
  assert.deepEqual(await codes({ spriteVersionNumber: '3' }), ['manifest-version']);
  assert.deepEqual(await codes({ spritesheetPath: '../spritesheet.webp' }), ['manifest-sheet-path']);
  assert.deepEqual(await codes({ spritesheetPath: 'other.webp' }), ['manifest-sheet-path']);
  const files = await petFiles(sheet);
  files.entries.delete('pet.json');
  assert.deepEqual((await validatePet(files, 3, 'tester')).issues.map((issue) => issue.code), ['manifest-missing']);
});

test('네 가장자리를 모두 본다', async () => {
  const cases = [
    { name: '왼쪽', rect: [0, 60, 50, 20], box: { x: 192, y: 892, width: 1, height: 20 } },
    { name: '오른쪽', rect: [142, 60, 50, 20], box: { x: 383, y: 892, width: 1, height: 20 } },
    { name: '위쪽', rect: [60, 0, 20, 50], box: { x: 252, y: 832, width: 20, height: 1 } },
    { name: '아래쪽', rect: [60, 158, 20, 50], box: { x: 252, y: 1039, width: 20, height: 1 } },
  ] as const;
  for (const { name, rect, box } of cases) {
    const sheet = validSheet();
    fillCell(sheet, 4, 1, rect);
    const found = find((await inspect(sheet)).issues, 'edge-contact');
    assert.equal(found.length, 1, name);
    assert.ok(found[0]!.message.includes(`${name} 가장자리`));
    assert.deepEqual(found[0]!.box, box);
  }
});

test('시트 모서리의 픽셀 하나도 공식 도구처럼 오류로 본다', async () => {
  for (const [x, y] of [[0, 0], [1535, 0], [0, 3535], [1535, 3535]] as const) {
    const sheet = validSheet();
    sheet.data.set([1, 1, 1, 1], (y * sheet.width + x) * 4);
    const report = await inspect(sheet);
    assert.equal(report.ok, false);
    assert.match(find(report.issues, 'corner-painted')[0]!.message, new RegExp(`x ${x}, y ${y}`));
  }
});

test('이웃한 시선, 중립과 방향 시선, 통째로 같은 두 동작의 반복을 의심한다', async () => {
  const copyCell = (sheet: RgbaImage, from: readonly [number, number], to: readonly [number, number]) => {
    for (let y = 0; y < v3.cellHeight; y += 1) {
      const start = ((from[0] * v3.cellHeight + y) * sheet.width + from[1] * v3.cellWidth) * 4;
      sheet.data.copyWithin(((to[0] * v3.cellHeight + y) * sheet.width + to[1] * v3.cellWidth) * 4, start, start + v3.cellWidth * 4);
    }
  };
  const gaze = validSheet();
  copyCell(gaze, [10, 7], [9, 0]);
  const [wrapped] = find((await inspect(gaze)).issues, 'repeated-frame');
  assert.match(wrapped!.message, /이웃한 시선.*10행 7열과 9행 0열/, '337.5도와 0도도 이웃이다');

  const neutral = validSheet();
  copyCell(neutral, [9, 3], [0, 6]);
  assert.match(find((await inspect(neutral)).issues, 'repeated-frame')[0]!.message, /중립 시선.*0행 6열과 9행 3열/);

  const actions = validSheet();
  for (const col of [0, 1, 2, 3]) copyCell(actions, [6, col], [8, col]);
  const [same] = find((await inspect(actions)).issues, 'repeated-action');
  assert.match(same!.message, /입력 대기\(6행\)과 검토\(8행\)/);
  assert.equal(same!.action, 'review');
});

test('같은 그림이 여러 장이어도 프레임마다 한 번만 알린다', async () => {
  const sheet = validSheet();
  for (const col of [0, 1, 2, 3]) {
    clearCell(sheet, 8, col);
    fillCell(sheet, 8, col, [50, 50, 80, 80], [9, 9, 9, 255]);
  }
  const found = find((await inspect(sheet)).issues, 'repeated-frame');
  assert.deepEqual(found.map((issue) => issue.col), [1, 2, 3]);
  assert.ok(found.every((issue) => issue.message.includes('8행 0열과')));
});

test('움직이는 WebP를 거절한다', async () => {
  const pages = Buffer.concat([Buffer.alloc(64 * 64 * 4, 90), Buffer.alloc(64 * 64 * 4, 200)]);
  const animated = await sharp(pages, { raw: { width: 64, height: 128, channels: 4, pageHeight: 64 } })
    .webp({ lossless: true, loop: 0, delay: [100, 100] })
    .toBuffer();
  const { issues } = await inspect(animated);
  assert.equal(find(issues, 'animated-sheet').length, 1);
  assert.equal(find(issues, 'lossy-sheet').length, 0);
});

test('빈 시선의 이름에 맞는 조사를 붙인다', async () => {
  const sheet = validSheet();
  clearCell(sheet, 9, 4);
  clearCell(sheet, 3, 0);
  const messages = find((await inspect(sheet)).issues, 'frame-missing').map((issue) => issue.message);
  assert.match(messages[0]!, /^인사 1번째 프레임이 비어/);
  assert.match(messages[1]!, /^시선 90도가 비어/);
});

test('다른 캐릭터의 펫이나 군더더기 파일이 든 펫을 거절한다', async () => {
  const files = await petFiles(validSheet());
  const codes = async (id: string) => (await validatePet(files, 3, id)).issues.map((issue) => issue.code);
  assert.deepEqual(await codes('someone-else'), ['folder-id']);
  files.entries.set('evil.sh', new Uint8Array([1]));
  assert.deepEqual(await codes('tester'), ['unexpected-file']);
});
