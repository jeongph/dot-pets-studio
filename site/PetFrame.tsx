import { useEffect, useRef } from 'react';
import type { CellSpec } from '../src/spec/index.ts';
import { CELL_HEIGHT, CELL_WIDTH, renderCell } from '../src/maker/render.ts';
import type { PetRecipe } from '../src/maker/recipe.ts';

const drawn = new WeakMap<PetRecipe, Map<string, ImageData>>();

/** 같은 펫의 같은 칸은 한 번만 그린다. */
function frameOf(recipe: PetRecipe, cell: CellSpec): ImageData {
  let frames = drawn.get(recipe);
  if (!frames) drawn.set(recipe, (frames = new Map()));
  let frame = frames.get(cell.key);
  if (!frame) {
    frame = new ImageData(new Uint8ClampedArray(renderCell(recipe, cell).data), CELL_WIDTH, CELL_HEIGHT);
    frames.set(cell.key, frame);
  }
  return frame;
}

interface Props {
  recipe: PetRecipe;
  cell: CellSpec;
  /** 화면에 보이는 폭(px) */
  width: number;
}

/** 내려받을 파일과 같은 코드로 한 칸을 그린다. 장식이므로 이름은 부모가 붙인다. */
export function PetFrame({ recipe, cell, width }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    ref.current?.getContext('2d')?.putImageData(frameOf(recipe, cell), 0, 0);
  }, [recipe, cell]);
  return (
    <canvas
      ref={ref}
      className="pet-frame"
      width={CELL_WIDTH}
      height={CELL_HEIGHT}
      style={{ width, height: (width * CELL_HEIGHT) / CELL_WIDTH }}
      aria-hidden="true"
    />
  );
}
