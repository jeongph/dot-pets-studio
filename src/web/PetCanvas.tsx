import { useEffect, useRef } from 'react';
import type { CellSpec, PetSpec } from '../spec/index.ts';

interface Props {
  bitmap: ImageBitmap;
  spec: PetSpec;
  cell: Pick<CellSpec, 'row' | 'col'>;
  /** 화면에 보이는 폭(px). 높이는 셀 비율을 따른다. */
  width: number;
  label?: string;
}

/** 시트의 한 칸을 도트를 뭉개지 않고 키우거나 줄여 그린다. */
export function PetCanvas({ bitmap, spec, cell, width, label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { row, col } = cell;
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, spec.cellWidth, spec.cellHeight);
    ctx.drawImage(
      bitmap,
      col * spec.cellWidth, row * spec.cellHeight, spec.cellWidth, spec.cellHeight,
      0, 0, spec.cellWidth, spec.cellHeight,
    );
  }, [bitmap, spec, row, col]);
  return (
    <canvas
      ref={ref}
      className="pet-canvas"
      width={spec.cellWidth}
      height={spec.cellHeight}
      style={{ width, height: (width * spec.cellHeight) / spec.cellWidth }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}
