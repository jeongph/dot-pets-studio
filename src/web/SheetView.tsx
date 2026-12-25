import { useEffect, useRef } from 'react';
import { findCell, type PetSpec } from '../spec/index.ts';
import type { Issue } from '../studio/report.ts';
import { severityAt } from './issues.ts';
import type { Backdrop } from './Stage.tsx';

export interface CellPosition {
  row: number;
  col: number;
}

interface Props {
  bitmap: ImageBitmap;
  spec: PetSpec;
  issues: Issue[];
  selected: CellPosition | null;
  /** 동작이나 문제를 새로 고를 때마다 커지는 수 */
  reveal: number;
  playing: boolean;
  backdrop: Backdrop;
  onSelect: (position: CellPosition) => void;
}

function rowLabel(spec: PetSpec, row: number): string {
  return spec.actions.find((action) => action.row === row)?.label ?? '시선';
}

export function SheetView({ bitmap, spec, issues, selected, reveal, playing, backdrop, onSelect }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, bitmap.width, bitmap.height);
    ctx.drawImage(bitmap, 0, 0);
  }, [bitmap]);

  // 재생 중에 프레임마다 따라가면 사용자가 스크롤한 자리를 빼앗는다. 새로 골랐거나 멈춰 있을 때만 보여 준다.
  const revealed = useRef(-1);
  useEffect(() => {
    const picked = revealed.current !== reveal;
    revealed.current = reveal;
    if (!selected || (playing && !picked)) return;
    gridRef.current
      ?.querySelector(`[data-position="${selected.row}-${selected.col}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected, reveal]);

  return (
    <div className="sheet-view">
      <div className="sheet-rows" aria-hidden="true">
        {Array.from({ length: spec.rows }, (_, row) => (
          <span key={row}>
            <b>{row}</b> {rowLabel(spec, row)}
          </span>
        ))}
      </div>
      <div
        ref={gridRef}
        className={`sheet-grid ${backdrop}`}
        data-testid="sheet"
        style={{
          aspectRatio: `${spec.width} / ${spec.height}`,
          gridTemplateColumns: `repeat(${spec.columns}, 1fr)`,
          gridTemplateRows: `repeat(${spec.rows}, 1fr)`,
        }}
      >
        <canvas ref={canvasRef} width={bitmap.width} height={bitmap.height} aria-hidden="true" />
        {Array.from({ length: spec.rows * spec.columns }, (_, i) => {
          const row = Math.floor(i / spec.columns);
          const col = i % spec.columns;
          const cell = findCell(spec, row, col);
          const label = `${row}행 ${col}열, ${cell?.label ?? '비워 두는 칸'}`;
          return (
            <button
              type="button"
              key={i}
              data-position={`${row}-${col}`}
              className={cell ? undefined : 'unused'}
              data-severity={severityAt(issues, row, col)}
              aria-label={label}
              title={label}
              aria-pressed={selected?.row === row && selected.col === col}
              onClick={() => onSelect({ row, col })}
            />
          );
        })}
      </div>
    </div>
  );
}
