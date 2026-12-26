import { v3, type CellSpec } from '../spec/index.ts';
import { createImage, paste, scaleUp, type RgbaImage } from '../studio/raster.ts';
import { Art } from './art.ts';
import type { Stage } from './body.ts';
import { cat } from './cat.ts';
import { Coat } from './coat.ts';
import { dog } from './dog.ts';
import { poseOf, type SitPose, type WalkPose } from './poses.ts';
import { rabbit } from './rabbit.ts';
import type { PetRecipe } from './recipe.ts';

/** 도트 한 칸을 시트에서 몇 픽셀로 키우는지 */
export const PIXEL_SCALE = 4;
export const CELL_WIDTH = v3.cellWidth / PIXEL_SCALE;
export const CELL_HEIGHT = v3.cellHeight / PIXEL_SCALE;

/** 동물마다 몸의 구조가 달라 앉기와 걷기를 각자 그린다. */
interface Anatomy {
  sit(stage: Stage, pose: SitPose): void;
  walk(stage: Stage, pose: WalkPose): void;
}

const ANATOMY: Record<PetRecipe['species'], Anatomy> = { cat, dog, rabbit };

/** 한 칸을 도트 크기 그대로(48×52) 그린다. 그리는 과정을 살피려면 art를 넘긴다. */
export function renderCell(recipe: PetRecipe, cell: CellSpec, art = new Art(CELL_WIDTH, CELL_HEIGHT)): RgbaImage {
  const pose = poseOf(cell);
  const mirrored = pose.kind === 'walk' && pose.mirrored;
  const stage: Stage = { art, coat: new Coat(recipe, mirrored), recipe };
  const anatomy = ANATOMY[recipe.species];
  if (pose.kind === 'sit') anatomy.sit(stage, pose);
  else anatomy.walk(stage, pose);
  art.dropCrumbs();
  art.outline(stage.coat.line);
  return (mirrored ? art.mirrored() : art).toImage();
}

/** 규격 크기의 시트 전체 */
export function renderSheet(recipe: PetRecipe): RgbaImage {
  const sheet = createImage(v3.width, v3.height);
  for (const cell of v3.cells) {
    paste(sheet, scaleUp(renderCell(recipe, cell), PIXEL_SCALE), cell.col * v3.cellWidth, cell.row * v3.cellHeight);
  }
  return sheet;
}
