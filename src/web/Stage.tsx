import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { CellSpec, PetSpec } from '../spec/index.ts';
import type { Issue } from '../studio/report.ts';
import { DRAG_THRESHOLD, gazeFromPointer, nextHeading } from '../spec/motion.ts';
import { GAZE_TRACK, gazeFrame, getTrack, movementFrame } from '../spec/playback.ts';
import { useElapsed, type Player } from './hooks.ts';
import { PetCanvas } from './PetCanvas.tsx';

export type Backdrop = 'light' | 'dark' | 'checker';

interface Props {
  bitmap: ImageBitmap;
  spec: PetSpec;
  player: Player;
  width: number;
  backdrop: Backdrop;
  name: string;
  issues: Issue[];
}

interface Point {
  x: number;
  y: number;
}

const CENTER: Point = { x: 0, y: 0 };
/** 펫 폭에 대한 중립 구역 반지름의 비율. 얼굴 위에 포인터가 있을 때쯤 정면을 본다. */
const NEUTRAL_RATIO = 0.17;
const KEY_STEP = 8;
const ARROWS: Record<string, readonly [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

export function Stage({ bitmap, spec, player, width, backdrop, name, issues }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  /** 무대 가운데에서 펫 중심까지의 거리 */
  const [offset, setOffset] = useState<Point>(CENTER);
  const [heading, setHeading] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ pointer: Point; grab: Point; heading: number | null } | null>(null);
  const keys = useRef(new Set<string>());
  const elapsed = useElapsed(heading !== null, player.speed);

  const height = (width * spec.cellHeight) / spec.cellWidth;
  const neutralRadius = width * NEUTRAL_RATIO;
  const following = player.track.id === GAZE_TRACK;

  const place = useCallback(
    (next: Point): Point => {
      const box = stageRef.current?.getBoundingClientRect();
      if (!box) return next;
      return {
        x: clamp(next.x, Math.max(0, (box.width - width) / 2)),
        y: clamp(next.y, Math.max(0, (box.height - height) / 2)),
      };
    },
    [width, height],
  );

  // 크기를 바꾸거나 창이 줄어도 펫이 무대 밖으로 나가지 않게 한다.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(() => setOffset((value) => place(value)));
    observer.observe(stage);
    return () => observer.disconnect();
  }, [place]);

  const fromCenter = (event: PointerEvent): Point => {
    const box = stageRef.current!.getBoundingClientRect();
    return { x: event.clientX - (box.left + box.width / 2), y: event.clientY - (box.top + box.height / 2) };
  };

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const point = fromCenter(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointer: point, grab: { x: point.x - offset.x, y: point.y - offset.y }, heading: null };
    setDragging(true);
  };

  const onPointerMove = (event: PointerEvent) => {
    const point = fromCenter(event);
    const current = drag.current;
    if (current) {
      const dx = point.x - current.pointer.x;
      const dy = point.y - current.pointer.y;
      const next = nextHeading(dx, dy, current.heading);
      // 문턱을 넘었을 때만 기준점을 옮겨야 천천히 끌어도 방향이 잡힌다.
      if (Math.abs(dx) >= DRAG_THRESHOLD || Math.abs(dy) >= DRAG_THRESHOLD) current.pointer = point;
      current.heading = next;
      setHeading(next);
      setOffset(place({ x: point.x - current.grab.x, y: point.y - current.grab.y }));
      return;
    }
    if (!following) return;
    const gaze = gazeFromPointer(point.x - offset.x, point.y - offset.y, neutralRadius, spec.gaze.count);
    player.select(GAZE_TRACK, gazeFrame(gaze));
  };

  const endDrag = () => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    setHeading(null);
  };

  const applyKeys = () => {
    let dx = 0;
    let dy = 0;
    for (const key of keys.current) {
      dx += ARROWS[key]![0];
      dy += ARROWS[key]![1];
    }
    if (dx === 0 && dy === 0) {
      setHeading(null);
      return;
    }
    setHeading(nextHeading(dx * KEY_STEP, dy * KEY_STEP, null));
    setOffset((value) => place({ x: value.x + dx * KEY_STEP, y: value.y + dy * KEY_STEP }));
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      setOffset(CENTER);
    } else if (event.key in ARROWS) {
      event.preventDefault();
      keys.current.add(event.key);
      applyKeys();
    }
  };

  const onKeyUp = (event: KeyboardEvent) => {
    if (!keys.current.delete(event.key)) return;
    if (keys.current.size === 0) setHeading(null);
  };

  const releaseKeys = () => {
    keys.current.clear();
    if (!drag.current) setHeading(null);
  };

  let cell: CellSpec = player.step.cell;
  let status: string;
  let track = player.track;
  if (heading !== null) {
    track = getTrack(spec, spec.headings.get(heading)!);
    cell = movementFrame(track, elapsed).cell;
    status = `${track.label}, ${heading}도`;
  } else {
    status = player.resting ? `쉬기로 돌아옴, ${cell.label}` : cell.label;
  }

  const activeAngle = heading ?? (cell.kind === 'gaze' ? cell.degrees : null);
  // 재생 중에 글자가 깜빡이지 않게, 지금 프레임이 아니라 동작 전체의 문제를 보여 준다.
  const troubles = issues.filter((issue) => track.frames.some((frame) => frame.cell.row === issue.row && frame.cell.col === issue.col));
  const trouble = troubles.find((issue) => issue.severity === 'error') ?? troubles[0];
  const showDial = following || heading !== null;

  return (
    <div
      ref={stageRef}
      className={`stage ${backdrop}`}
      data-testid="stage"
      onPointerMove={onPointerMove}
      onPointerLeave={() => following && !drag.current && player.select(GAZE_TRACK, gazeFrame({ kind: 'neutral' }))}
    >
      <div
        className={`pet ${dragging ? 'dragging' : ''}`}
        data-testid="pet"
        data-cell={cell.key}
        style={{ width, height, transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))` }}
        tabIndex={0}
        role="application"
        aria-label={`${name}. 화살표 키로 옮기고 Esc로 가운데에 돌려놓습니다.`}
        onPointerDown={startDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onBlur={releaseKeys}
      >
        <PetCanvas bitmap={bitmap} spec={spec} cell={cell} width={width} />
      </div>
      {showDial && (
        <Dial
          x={offset.x}
          y={offset.y}
          radius={Math.hypot(width, height) / 2 + 8}
          neutralRadius={following && heading === null ? neutralRadius : 0}
          step={heading === null ? spec.gaze.stepDegrees : 45}
          active={activeAngle}
        />
      )}
      {trouble && (
        <p className="stage-issue" data-severity={trouble.severity} data-testid="stage-issue">
          {trouble.message}
          {troubles.length > 1 && ` 외 ${troubles.length - 1}건`}
        </p>
      )}
      <p className="stage-status" data-testid="status">
        {status} ({cell.row}행 {cell.col}열)
      </p>
      {(offset.x !== 0 || offset.y !== 0) && !dragging && (
        <button type="button" className="recenter" onClick={() => setOffset(CENTER)}>
          가운데로
        </button>
      )}
    </div>
  );
}

interface DialProps {
  x: number;
  y: number;
  radius: number;
  neutralRadius: number;
  step: number;
  active: number | null;
}

/** 펫을 둘러싼 방향 눈금. 지금 고른 방향만 진하게 보인다. */
function Dial({ x, y, radius, neutralRadius, step, active }: DialProps) {
  const size = radius * 2 + 40;
  const ticks = Array.from({ length: Math.round(360 / step) }, (_, i) => i * step);
  return (
    <svg
      className="dial"
      width={size}
      height={size}
      viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`}
      style={{ transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))` }}
      aria-hidden="true"
    >
      {neutralRadius > 0 && (
        <circle className={active === null ? 'neutral on' : 'neutral'} r={neutralRadius} />
      )}
      {ticks.map((angle) => (
        <line
          key={angle}
          className={angle === active ? 'on' : undefined}
          y1={-radius}
          y2={-radius - (angle === active ? 18 : angle % 90 === 0 ? 14 : 8)}
          transform={`rotate(${angle})`}
        />
      ))}
    </svg>
  );
}
