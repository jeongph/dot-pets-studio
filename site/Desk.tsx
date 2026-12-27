import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { v3, type ActionId, type CellSpec } from '../src/spec/index.ts';
import { DRAG_THRESHOLD, gazeFromPointer, nextHeading, type Gaze } from '../src/spec/motion.ts';
import { GAZE_TRACK, gazeFrame, getTrack, movementFrame } from '../src/spec/playback.ts';
import type { PetRecipe } from '../src/maker/recipe.ts';
import { PetFrame } from './PetFrame.tsx';

/** 바탕화면을 흉내 낸 무대. 펫이 실제로 쓰이는 상황을 눌러 보며 확인한다. */

const SITUATIONS: ReadonlyArray<{ id: ActionId; label: string }> = [
  { id: 'idle', label: '쉬고 있을 때' },
  { id: 'running', label: '일하는 중일 때' },
  { id: 'waiting', label: '대답을 기다릴 때' },
  { id: 'review', label: '다 끝났을 때' },
  { id: 'failed', label: '일이 막혔을 때' },
  { id: 'waving', label: '인사할 때' },
  { id: 'jumping', label: '포인터를 올렸을 때' },
];

interface Point {
  x: number;
  y: number;
}

const CENTER: Point = { x: 0, y: 0 };
const KEY_STEP = 8;
/** 포인터가 이만큼 멈춰 있으면 시선을 거두고 쉰다(ms). */
const LOOK_TIME = 2500;
const NEUTRAL_RATIO = 0.17;
const ARROWS: Record<string, readonly [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 동작의 프레임을 규격에 적힌 시간대로 넘긴다. */
function useActionCell(action: ActionId): CellSpec {
  const [frame, setFrame] = useState(0);
  const { frames } = getTrack(v3, action);
  const current = frames[frame % frames.length]!;
  useEffect(() => setFrame(0), [action]);
  useEffect(() => {
    if (prefersStill()) return;
    const timer = setTimeout(() => setFrame((value) => (value + 1) % frames.length), current.duration);
    return () => clearTimeout(timer);
  }, [frames.length, current, frame]);
  return current.cell;
}

/** 끌고 있는 동안의 걸음 */
function useWalkCell(heading: number | null): CellSpec | null {
  const [elapsed, setElapsed] = useState(0);
  const walking = heading !== null;
  useEffect(() => {
    if (!walking) return;
    const started = performance.now();
    setElapsed(0);
    const timer = setInterval(() => setElapsed(performance.now() - started), 60);
    return () => clearInterval(timer);
  }, [walking]);
  return heading === null ? null : movementFrame(getTrack(v3, v3.headings.get(heading)!), elapsed).cell;
}

/** children은 무대 위에 얹는다. */
export function Desk({ recipe, width, children }: { recipe: PetRecipe; width: number; children?: ReactNode }) {
  /** 펫이 돌아다니는 곳. 좁은 화면에서는 아래쪽 상황 버튼을 뺀 자리다. */
  const stageRef = useRef<HTMLDivElement>(null);
  const [situation, setSituation] = useState<ActionId>('idle');
  const [offset, setOffset] = useState<Point>(CENTER);
  const [heading, setHeading] = useState<number | null>(null);
  const [gaze, setGaze] = useState<Gaze | null>(null);
  const drag = useRef<{ pointer: Point; grab: Point; heading: number | null } | null>(null);
  const [dragging, setDragging] = useState(false);
  const keys = useRef(new Set<string>());
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);

  const actionCell = useActionCell(situation);
  const walkCell = useWalkCell(heading);
  const height = (width * v3.cellHeight) / v3.cellWidth;

  const place = useCallback(
    (next: Point): Point => {
      const box = stageRef.current?.getBoundingClientRect();
      if (!box) return next;
      return { x: clamp(next.x, Math.max(0, (box.width - width) / 2)), y: clamp(next.y, Math.max(0, (box.height - height) / 2)) };
    },
    [width, height],
  );

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(() => setOffset((value) => place(value)));
    observer.observe(stage);
    return () => observer.disconnect();
  }, [place]);

  useEffect(() => () => clearTimeout(rest.current), []);

  const fromCenter = (event: PointerEvent): Point => {
    const box = stageRef.current!.getBoundingClientRect();
    return { x: event.clientX - (box.left + box.width / 2), y: event.clientY - (box.top + box.height / 2) };
  };

  const look = (point: Point) => {
    if (situation !== 'idle') return;
    setGaze(gazeFromPointer(point.x - offset.x, point.y - offset.y, width * NEUTRAL_RATIO, v3.gaze.count));
    clearTimeout(rest.current);
    rest.current = setTimeout(() => setGaze(null), LOOK_TIME);
  };

  const onPointerMove = (event: PointerEvent) => {
    const point = fromCenter(event);
    const current = drag.current;
    if (!current) {
      look(point);
      return;
    }
    const dx = point.x - current.pointer.x;
    const dy = point.y - current.pointer.y;
    current.heading = nextHeading(dx, dy, current.heading);
    if (Math.abs(dx) >= DRAG_THRESHOLD || Math.abs(dy) >= DRAG_THRESHOLD) current.pointer = point;
    setHeading(current.heading);
    setOffset(place({ x: point.x - current.grab.x, y: point.y - current.grab.y }));
  };

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const point = fromCenter(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointer: point, grab: { x: point.x - offset.x, y: point.y - offset.y }, heading: null };
    setDragging(true);
  };

  const endDrag = () => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    setHeading(null);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') setOffset(CENTER);
    if (!(event.key in ARROWS)) return;
    event.preventDefault();
    keys.current.add(event.key);
    let dx = 0;
    let dy = 0;
    for (const key of keys.current) {
      dx += ARROWS[key]![0];
      dy += ARROWS[key]![1];
    }
    setHeading(dx === 0 && dy === 0 ? null : nextHeading(dx * KEY_STEP, dy * KEY_STEP, null));
    setOffset((value) => place({ x: value.x + dx * KEY_STEP, y: value.y + dy * KEY_STEP }));
  };

  const releaseKeys = () => {
    keys.current.clear();
    if (!drag.current) setHeading(null);
  };

  const gazeCell = gaze && situation === 'idle' ? getTrack(v3, GAZE_TRACK).frames[gazeFrame(gaze)]!.cell : null;
  const cell = walkCell ?? gazeCell ?? actionCell;

  return (
    <div className="desk" onPointerMove={onPointerMove} onPointerLeave={() => !drag.current && setGaze(null)}>
      <Hills />
      <div className="window">
        <p className="window-title">이럴 때 이렇게 움직여요</p>
        <div className="situations" role="group" aria-label="상황">
          {SITUATIONS.map(({ id, label }) => (
            <button type="button" key={id} aria-pressed={situation === id} onClick={() => setSituation(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div ref={stageRef} className="stage">
        <div
          className={dragging ? 'pet dragging' : 'pet'}
          data-testid="pet"
          data-cell={cell.key}
          style={{ width, height, transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))` }}
          tabIndex={0}
          role="application"
          aria-label={`${recipe.name}. 화살표 키로 옮기고 Esc로 가운데에 돌려놓습니다.`}
          onPointerDown={startDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
          onKeyDown={onKeyDown}
          onKeyUp={releaseKeys}
          onBlur={releaseKeys}
        >
          <PetFrame recipe={recipe} cell={cell} width={width} />
        </div>
      </div>
      <p className="desk-hint">펫을 끌어 보세요. 쉬고 있을 때는 눈이 포인터를 따라가요.</p>
      {children}
    </div>
  );
}

/** 도트 계단으로 쌓은 언덕 배경 */
function Hills() {
  const steps = (heights: readonly number[]) =>
    `M0 24${heights.map((height, i) => `V${24 - height}H${(i + 1) * 4}`).join('')}V24z`;
  return (
    <svg className="hills" viewBox="0 0 96 24" preserveAspectRatio="none" shapeRendering="crispEdges" aria-hidden="true">
      <path className="far" d={steps([9, 11, 13, 14, 15, 15, 14, 13, 11, 10, 9, 8, 9, 10, 12, 14, 16, 17, 18, 18, 17, 15, 13, 11])} />
      <path className="near" d={steps([4, 4, 5, 5, 6, 7, 8, 9, 9, 10, 10, 10, 9, 9, 8, 7, 6, 5, 5, 4, 4, 5, 6, 6])} />
    </svg>
  );
}
