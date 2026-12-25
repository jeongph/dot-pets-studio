import { findCell, getSpec, supportedVersions, type CellSpec, type PetSpec } from '../spec/index.ts';
import { messageOf } from './errors.ts';
import { MANIFEST_FILE, SPRITESHEET_FILE } from './manifest.ts';
import type { PetFiles } from './pet-zip.ts';
import { VISIBLE_ALPHA, type RgbaImage } from './raster.ts';
import type { Box, Issue, Report, SheetInfo } from './report.ts';
import { readWebpInfo, type DecodedImage } from './webp-info.ts';

export type DecodeSheet = (bytes: Uint8Array) => Promise<DecodedImage>;

/** 이보다 적게 칠한 칸은 비어 있다고 본다. 공식 validate_atlas.py의 기본값과 같다. */
const MIN_USED_PIXELS = 50;
/** 칸을 이만큼 채우면 배경이 남은 것으로 본다. 공식 validate_atlas.py의 기본값과 같다. */
const NEAR_OPAQUE_RATIO = 0.95;
/** 보이는 픽셀 가운데 이 비율보다 적게 바뀌면 반복 프레임으로 의심한다. */
const REPEAT_RATIO = 0.005;

interface CellStats {
  /** 알파가 0이 아닌 픽셀 수 */
  painted: number;
  /** 눈에 보이는 픽셀 수 */
  visible: number;
  /** 알파가 0이 아닌 픽셀을 감싸는 시트 좌표 */
  box: Box | null;
}

const at = (row: number, col: number) => `${row}행 ${col}열`;

/** 받침이 있으면 '이', 없으면 '가'를 붙인다. */
function withSubject(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return `${word}${code >= 0 && code < 11172 && code % 28 === 0 ? '가' : '이'}`;
}

function range(from: number, to: number): string {
  return from === to ? `${from}` : `${from}~${to}`;
}

function measureCell(sheet: RgbaImage, spec: PetSpec, row: number, col: number): CellStats {
  const left = col * spec.cellWidth;
  const top = row * spec.cellHeight;
  let painted = 0;
  let visible = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -1;
  let maxY = -1;
  for (let y = top; y < top + spec.cellHeight; y += 1) {
    for (let x = left; x < left + spec.cellWidth; x += 1) {
      const alpha = sheet.data[(y * sheet.width + x) * 4 + 3]!;
      if (alpha === 0) continue;
      painted += 1;
      if (alpha > VISIBLE_ALPHA) visible += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const box = painted > 0 ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : null;
  return { painted, visible, box };
}

function checkEdges(sheet: RgbaImage, spec: PetSpec, cell: CellSpec, issues: Issue[]): void {
  const left = cell.col * spec.cellWidth;
  const top = cell.row * spec.cellHeight;
  const right = left + spec.cellWidth - 1;
  const bottom = top + spec.cellHeight - 1;
  const visible = (x: number, y: number) => sheet.data[(y * sheet.width + x) * 4 + 3]! > VISIBLE_ALPHA;
  const sides = [
    { name: '왼쪽', length: spec.cellHeight, point: (i: number) => [left, top + i] as const },
    { name: '오른쪽', length: spec.cellHeight, point: (i: number) => [right, top + i] as const },
    { name: '위쪽', length: spec.cellWidth, point: (i: number) => [left + i, top] as const },
    { name: '아래쪽', length: spec.cellWidth, point: (i: number) => [left + i, bottom] as const },
  ];
  for (const side of sides) {
    let first = -1;
    let last = -1;
    for (let i = 0; i < side.length; i += 1) {
      if (!visible(...side.point(i))) continue;
      if (first < 0) first = i;
      last = i;
    }
    if (first < 0) continue;
    const [x1, y1] = side.point(first);
    const [x2, y2] = side.point(last);
    issues.push({
      severity: 'warning',
      code: 'edge-contact',
      message: `${cell.label}: ${side.name} 가장자리에 그림이 닿아 잘렸을 수 있습니다(${at(cell.row, cell.col)}, 시트 x ${range(x1, x2)}, y ${range(y1, y2)}).`,
      action: actionOf(cell),
      row: cell.row,
      col: cell.col,
      box: { x: x1, y: y1, width: x2 - x1 + 1, height: y2 - y1 + 1 },
    });
  }
}

function actionOf(cell: CellSpec): string {
  return cell.kind === 'action' ? cell.action : cell.kind;
}

/** 두 칸에서 다르게 보이는 픽셀 수. 둘 다 투명하면 색이 달라도 같다고 본다. */
function countDifferences(sheet: RgbaImage, spec: PetSpec, a: CellSpec, b: CellSpec): number {
  const words = new Uint32Array(sheet.data.buffer, sheet.data.byteOffset, sheet.width * sheet.height);
  let count = 0;
  for (let y = 0; y < spec.cellHeight; y += 1) {
    const rowA = (a.row * spec.cellHeight + y) * sheet.width + a.col * spec.cellWidth;
    const rowB = (b.row * spec.cellHeight + y) * sheet.width + b.col * spec.cellWidth;
    for (let x = 0; x < spec.cellWidth; x += 1) {
      if (words[rowA + x] === words[rowB + x]) continue;
      const alphaA = sheet.data[(rowA + x) * 4 + 3];
      const alphaB = sheet.data[(rowB + x) * 4 + 3];
      if (alphaA !== 0 || alphaB !== 0) count += 1;
    }
  }
  return count;
}

function checkRepeats(sheet: RgbaImage, spec: PetSpec, stats: Map<string, CellStats>, issues: Issue[]): void {
  const usable = (cell: CellSpec) => stats.get(cell.key)!.painted >= MIN_USED_PIXELS;
  const report = (a: CellSpec, b: CellSpec, different: number, what: string) => {
    issues.push({
      severity: 'warning',
      code: 'repeated-frame',
      message: `${what}: ${at(a.row, a.col)}과 ${at(b.row, b.col)}의 그림이 ${different === 0 ? '똑같습니다' : `거의 같습니다(다른 픽셀 ${different}개)`}.`,
      action: actionOf(b),
      row: b.row,
      col: b.col,
      box: { x: b.col * spec.cellWidth, y: b.row * spec.cellHeight, width: spec.cellWidth, height: spec.cellHeight },
    });
  };
  const compare = (a: CellSpec, b: CellSpec, what: string): boolean => {
    if (!usable(a) || !usable(b)) return false;
    const different = countDifferences(sheet, spec, a, b);
    const visible = Math.max(stats.get(a.key)!.visible, stats.get(b.key)!.visible);
    if (different > visible * REPEAT_RATIO) return false;
    report(a, b, different, what);
    return true;
  };

  const framesOf = (id: string) => spec.cells.filter((cell) => cell.kind === 'action' && cell.action === id);
  for (const action of spec.actions) {
    const frames = framesOf(action.id);
    // 여러 장이 같아도 프레임마다 한 번만, 처음 나온 같은 그림과 짝지어 알린다.
    frames.forEach((b, i) => frames.slice(0, i).some((a) => compare(a, b, `${action.label} 반복 프레임 의심`)));
  }

  const gaze = spec.cells.filter((cell) => cell.kind === 'gaze');
  gaze.forEach((cell, i) => compare(cell, gaze[(i + 1) % gaze.length]!, '이웃한 시선 반복 의심'));
  const neutral = spec.cells.find((cell) => cell.kind === 'neutral');
  if (neutral) gaze.forEach((cell) => compare(neutral, cell, '중립 시선과 방향 시선 반복 의심'));

  spec.actions.forEach((first, i) => {
    for (const second of spec.actions.slice(i + 1)) {
      const a = framesOf(first.id);
      const b = framesOf(second.id);
      const same =
        a.length === b.length &&
        a.every((cell, n) => usable(cell) && usable(b[n]!) && countDifferences(sheet, spec, cell, b[n]!) === 0);
      if (!same) continue;
      issues.push({
        severity: 'warning',
        code: 'repeated-action',
        message: `${first.label}(${first.row}행)과 ${second.label}(${second.row}행)의 모든 프레임이 똑같습니다.`,
        action: second.id,
        row: second.row,
        col: 0,
      });
    }
  });
}

function checkCells(sheet: RgbaImage, spec: PetSpec, issues: Issue[]): void {
  const stats = new Map<string, CellStats>();
  const strayNeutral: number[] = [];
  for (let row = 0; row < spec.rows; row += 1) {
    for (let col = 0; col < spec.columns; col += 1) {
      const cell = findCell(spec, row, col);
      const measured = measureCell(sheet, spec, row, col);
      if (cell) {
        stats.set(cell.key, measured);
        continue;
      }
      if (!measured.box) continue;
      if (row === spec.gaze.neutral.row) strayNeutral.push(col);
      issues.push({
        severity: 'error',
        code: 'unused-cell-painted',
        message: `쓰지 않는 칸 ${at(row, col)}에 투명하지 않은 픽셀이 ${measured.painted}개 있습니다(시트 x ${measured.box.x}, y ${measured.box.y}부터 ${measured.box.width}×${measured.box.height}).`,
        row,
        col,
        box: measured.box,
      });
    }
  }

  for (const cell of spec.cells) {
    const { painted } = stats.get(cell.key)!;
    if (painted < MIN_USED_PIXELS) {
      const hint =
        cell.kind === 'neutral' && strayNeutral.length > 0
          ? ` 같은 행 ${strayNeutral.join(', ')}열에 그림이 있으니 위치를 확인해 주세요.`
          : '';
      issues.push({
        severity: 'error',
        code: cell.kind === 'neutral' ? 'neutral-missing' : 'frame-missing',
        message: `${withSubject(cell.label)} 비어 있습니다(${at(cell.row, cell.col)}, 칠한 픽셀 ${painted}개).${hint}`,
        action: actionOf(cell),
        row: cell.row,
        col: cell.col,
        box: { x: cell.col * spec.cellWidth, y: cell.row * spec.cellHeight, width: spec.cellWidth, height: spec.cellHeight },
      });
      continue;
    }
    if (painted > spec.cellWidth * spec.cellHeight * NEAR_OPAQUE_RATIO) {
      issues.push({
        severity: 'error',
        code: 'opaque-background',
        message: `${withSubject(cell.label)} 칸을 거의 다 채웁니다(${at(cell.row, cell.col)}). 배경이 투명한지 확인해 주세요.`,
        action: actionOf(cell),
        row: cell.row,
        col: cell.col,
      });
      continue;
    }
    checkEdges(sheet, spec, cell, issues);
  }
  checkRepeats(sheet, spec, stats, issues);
}

/** 공식 도구는 시트의 네 모서리가 완전히 투명하지 않으면 배경이 남은 것으로 본다. */
function checkCorners(sheet: RgbaImage, issues: Issue[]): void {
  const right = sheet.width - 1;
  const bottom = sheet.height - 1;
  const painted = [[0, 0], [right, 0], [0, bottom], [right, bottom]]
    .filter(([x, y]) => sheet.data[(y! * sheet.width + x!) * 4 + 3] !== 0)
    .map(([x, y]) => `x ${x}, y ${y}`);
  if (painted.length === 0) return;
  issues.push({
    severity: 'error',
    code: 'corner-painted',
    message: `시트의 모서리가 투명하지 않습니다(${painted.join(' / ')}). 공식 도구가 오류로 봅니다.`,
  });
}

function checkHiddenColor(sheet: RgbaImage, issues: Issue[]): void {
  let count = 0;
  let first = -1;
  for (let i = 0; i < sheet.data.length; i += 4) {
    if (sheet.data[i + 3] !== 0) continue;
    if (sheet.data[i] || sheet.data[i + 1] || sheet.data[i + 2]) {
      if (first < 0) first = i / 4;
      count += 1;
    }
  }
  if (count === 0) return;
  issues.push({
    severity: 'error',
    code: 'hidden-color',
    message: `완전히 투명한 픽셀 ${count}개에 색이 남아 있습니다(처음 나온 곳: 시트 x ${first % sheet.width}, y ${Math.floor(first / sheet.width)}). 공식 도구가 오류로 봅니다.`,
  });
}

function describeWrongSize(width: number, height: number): string {
  if (width === 1536 && height === 1872) return ' 웹 업로드용(v1) 크기입니다.';
  if (width === 1536 && height === 2288) return ' v2 크기입니다.';
  return '';
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', Uint8Array.from(bytes)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function checkSheet(bytes: Uint8Array, spec: PetSpec, issues: Issue[], decode: DecodeSheet): Promise<SheetInfo | null> {
  const error = (code: string, message: string) => issues.push({ severity: 'error', code, message });
  const webp = readWebpInfo(bytes);
  if (!webp) error('not-webp', '스프라이트 시트가 WebP 파일이 아닙니다.');
  let sheet: DecodedImage;
  try {
    sheet = await decode(bytes);
  } catch (cause) {
    error('unreadable-sheet', `스프라이트 시트를 읽을 수 없습니다: ${messageOf(cause)}`);
    return null;
  }
  if (webp?.animated) error('animated-sheet', '움직이는 WebP입니다. 정지 이미지 한 장이어야 합니다.');
  if (webp && !webp.animated && !webp.lossless) error('lossy-sheet', '손실 압축된 WebP입니다. 무손실로 저장해야 합니다.');
  if (!sheet.hasAlpha) error('no-alpha', '알파 채널이 없습니다.');
  if (sheet.width !== spec.width || sheet.height !== spec.height) {
    error(
      'wrong-size',
      `시트 크기가 ${sheet.width}×${sheet.height}입니다. v${spec.version}은 ${spec.width}×${spec.height}이어야 합니다.${describeWrongSize(sheet.width, sheet.height)}`,
    );
  } else if (sheet.hasAlpha) {
    checkHiddenColor(sheet, issues);
    checkCorners(sheet, issues);
    checkCells(sheet, spec, issues);
  }
  return {
    bytes: bytes.length,
    sha256: await sha256(bytes),
    width: sheet.width,
    height: sheet.height,
    lossless: webp?.lossless ?? false,
  };
}

/** 매니페스트를 검사하고, 버전을 알아낼 수 있으면 해당 규격을 돌려준다. */
function checkManifest(pet: PetFiles, issues: Issue[]): PetSpec | null {
  const error = (code: string, message: string) => issues.push({ severity: 'error', code, message });
  const bytes = pet.entries.get(MANIFEST_FILE);
  if (!bytes) {
    error('manifest-missing', `${MANIFEST_FILE}이 없습니다.`);
    return null;
  }
  let manifest: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('객체가 아닙니다');
    manifest = parsed as Record<string, unknown>;
  } catch (cause) {
    error('manifest-unreadable', `${MANIFEST_FILE}을 읽을 수 없습니다: ${messageOf(cause)}`);
    return null;
  }
  for (const field of ['id', 'displayName', 'description', 'spritesheetPath']) {
    const value = manifest[field];
    if (typeof value !== 'string' || value.trim() === '') {
      error('manifest-field', `${MANIFEST_FILE}의 ${field} 항목이 비어 있거나 글자가 아닙니다.`);
    }
  }
  if (typeof manifest.id === 'string' && manifest.id !== pet.folder) {
    error('manifest-id', `${MANIFEST_FILE}의 id(${manifest.id})와 폴더 이름(${pet.folder})이 다릅니다.`);
  }
  const version = manifest.spriteVersionNumber;
  let spec: PetSpec | null = null;
  if (typeof version === 'number' && supportedVersions.includes(version)) {
    spec = getSpec(version);
  } else {
    error(
      'manifest-version',
      `spriteVersionNumber가 ${JSON.stringify(version) ?? '없음'}입니다. 지원하는 값은 ${supportedVersions.join(', ')}입니다.`,
    );
  }
  const sheetPath = manifest.spritesheetPath;
  if (typeof sheetPath === 'string' && sheetPath.trim() !== '' && sheetPath !== SPRITESHEET_FILE) {
    error('manifest-sheet-path', `spritesheetPath가 ${sheetPath}입니다. ${SPRITESHEET_FILE}이어야 합니다.`);
  }
  return spec;
}

function checkFiles(pet: PetFiles, expectedId: string, issues: Issue[]): void {
  const error = (code: string, message: string) => issues.push({ severity: 'error', code, message });
  if (pet.folder !== expectedId) {
    error('folder-id', `펫 폴더 이름이 ${pet.folder}입니다. 이 캐릭터의 id인 ${expectedId}와 같아야 합니다.`);
  }
  if (!pet.entries.has(SPRITESHEET_FILE)) error('sheet-missing', `${SPRITESHEET_FILE} 파일이 없습니다.`);
  const extra = [...pet.entries.keys()].filter((name) => name !== MANIFEST_FILE && name !== SPRITESHEET_FILE);
  if (extra.length > 0) error('unexpected-file', `펫 폴더에 필요 없는 파일이 있습니다: ${extra.join(', ')}`);
}

/**
 * 펫 폴더 하나를 처음부터 다시 읽어 검사한다. 제작 방식과 상관없이 같은 검사를 거친다.
 * Node와 브라우저가 함께 쓰므로 시트의 압축을 푸는 방법은 밖에서 받는다.
 */
export async function inspectFiles(pet: PetFiles, fallbackVersion: number, expectedId: string, decode: DecodeSheet): Promise<Report> {
  const issues: Issue[] = [];
  checkFiles(pet, expectedId, issues);
  // 매니페스트가 잘못돼도 시트의 문제까지 한 번에 보여 준다.
  const target = checkManifest(pet, issues) ?? getSpec(fallbackVersion);
  const bytes = pet.entries.get(SPRITESHEET_FILE);
  const sheet = bytes ? await checkSheet(bytes, target, issues, decode) : null;
  return {
    ok: !issues.some((issue) => issue.severity === 'error'),
    specVersion: target.version,
    sheet,
    issues,
  };
}
