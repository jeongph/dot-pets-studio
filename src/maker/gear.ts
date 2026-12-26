import type { Art } from './art.ts';
import type { Stage } from './body.ts';
import { blend, brightness, colorGap, INK } from './color.ts';
import type { PetRecipe } from './recipe.ts';
import { clip, ellipse, rect, stroke, type Point, type Shape } from './shapes.ts';

/** 어떤 동물이든 함께 쓰는 소품과 도구. 어디에 놓을지는 동물마다 정해서 넘긴다. */

const deep = (color: string) => blend(color, INK, 0.38);
const bright = (color: string) => blend(color, '#ffffff', brightness(color) < 0.3 ? 0.25 : 0.4);

/** 목을 따라 두른 선. path는 뒤에서 앞으로 잇고, front는 방울이나 매듭을 다는 자리다. */
export interface Neck {
  path: readonly Point[];
  front: Point;
  /** 뒤에서 볼 때는 방울이 보이지 않는다. */
  hidden?: boolean;
}

export function drawNeckwear(art: Art, recipe: PetRecipe, { path, front, hidden = false }: Neck, within?: Shape): void {
  const { accessory, accessoryColor: color } = recipe;
  const fit = (shape: Shape) => (within ? clip(shape, within.has) : shape);
  if (accessory === 'collar' || accessory === 'bell') {
    art.part(fit(stroke(path, 1.15)), color, { rim: true });
    if (hidden) return;
    if (accessory === 'collar') art.stamp(front[0], front[1], ['HH', 'HH'], { H: bright(color) });
    else art.stamp(front[0], front[1] + 1.4, ['.GG.', 'GHGG', 'GGKG', '.GG.'], { G: '#f2c22e', H: '#fff3b8', K: '#7a5312' });
  }
  if (accessory === 'scarf') {
    if (!hidden) art.part(stroke([[front[0] + 1, front[1]], [front[0] + 2.6, front[1] + 3], [front[0] + 2.2, front[1] + 7]], 1.6, 2.2), color, { seam: deep(color), rim: true });
    art.part(stroke(path, 1.9), color, { rim: true });
    if (!hidden) art.part(ellipse(front[0] + 0.6, front[1] + 0.4, 2, 1.8), bright(color), { seam: deep(color) });
  }
}

/** 귀 옆에 다는 리본 */
export function drawBow(art: Art, recipe: PetRecipe, [x, y]: Point): void {
  if (recipe.accessory !== 'bow') return;
  const color = recipe.accessoryColor;
  art.stamp(x, y, ['.DD...DD.', 'DCCD.DCCD', 'DCHCDCHCD', 'DCCD.DCCD', '.DD...DD.'], { C: color, D: deep(color), H: bright(color) });
}

/** 안경테의 색. 고른 색이 눈가의 털에 묻히면 밝히거나 어둡게 한 것 가운데 가장 잘 보이는 것을 쓴다. */
function frameColor({ coat, recipe: { accessoryColor: color } }: Stage): string {
  const around = [coat.fur, coat.head(-6.5, 0), coat.head(6.5, 0)];
  const clarity = (frame: string) => Math.min(...around.map((fur) => colorGap(frame, fur)));
  if (clarity(color) > 0.12) return color;
  const others = [blend(color, '#ffffff', 0.45), blend(color, '#ffffff', 0.75), blend(color, INK, 0.5)];
  return others.reduce((best, next) => (clarity(next) > clarity(best) ? next : best), color);
}

/** 눈마다 테를 두르고 사이를 잇는다. size는 눈의 폭과 홀짝이 같아야 가운데가 맞는다. arm을 주면 안경다리를 거기까지 뻗는다. */
export function drawGlasses(stage: Stage, centers: readonly Point[], size: 8 | 9, arm?: Point): void {
  const { art, recipe } = stage;
  if (recipe.accessory !== 'glasses') return;
  const r = size / 2;
  const snap = (value: number) => (size === 8 ? Math.round(value) : Math.floor(value) + 0.5);
  const eyes = centers.map(([x, y]): Point => [snap(x), snap(y)]);
  const color = frameColor(stage);
  const line = (from: Point, to: Point) => art.part(stroke([from, to], 0.55), color);
  if (arm) line([eyes[0]![0] - r, eyes[0]![1]], arm);
  if (eyes.length === 2) line([eyes[0]![0] + r, eyes[0]![1]], [eyes[1]![0] - r, eyes[1]![1]]);
  for (const [x, y] of eyes) {
    const hole = ellipse(x, y, r - 1, r - 1, { power: 2.6 });
    art.part(clip(ellipse(x, y, r, r, { power: 2.6 }), (px, py) => !hole.has(px, py)), color);
  }
}

/** 화면이 펫 쪽을 보는 노트북. 뚜껑의 뒷면이 보인다. */
export function drawLaptop(art: Art, y: number): void {
  const lid = '#7f8bb3';
  art.part(rect(13, y - 11, 35, y), lid, { seam: '#46507a' });
  art.part(rect(13, y - 11, 35, y - 10), '#a9b4d8');
  art.stamp(24, y - 5.5, ['HH.HH', 'HHHHH', '.HHH.', '..H..'], { H: '#ffd9e0' });
  art.part(rect(10, y, 38, y + 2), '#b9c2e2', { seam: '#46507a' });
}

/** 돋보기. 렌즈 안은 색을 밝혀 유리처럼 보이게 한다. */
export function drawLens(art: Art, [x, y]: Point, hand: Point): void {
  const [dx, dy] = [hand[0] - x, hand[1] - y];
  const length = Math.hypot(dx, dy) || 1;
  const rim: Point = [x + (dx / length) * 5.6, y + (dy / length) * 5.6];
  art.part(stroke([rim, hand], 1.2), '#8a5a34', { seam: '#4c2f1f' });
  art.tint(ellipse(x, y, 4.8, 4.8), (color) => blend(color, '#d9f1ff', 0.3));
  art.part(clip(ellipse(x, y, 5.9, 5.9), (px, py) => !ellipse(x, y, 4.7, 4.7).has(px, py)), '#e0a93a');
  art.stamp(x + 2.4, y - 2.6, ['W.', '.W'], { W: '#ffffff' });
}

