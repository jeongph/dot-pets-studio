import type { PetSpec } from '../spec/index.ts';
import type { Issue } from '../studio/report.ts';
import { GAZE_TRACK } from '../spec/playback.ts';
import type { Player } from './hooks.ts';
import { severityAt } from './issues.ts';
import { PetCanvas } from './PetCanvas.tsx';

interface Props {
  bitmap: ImageBitmap;
  spec: PetSpec;
  player: Player;
  issues: Issue[];
}

const SPEEDS = [0.25, 0.5, 1, 2, 4];

export function Timeline({ bitmap, spec, player, issues }: Props) {
  const { track, frame, playing } = player;
  const isGaze = track.id === GAZE_TRACK;
  const isState = spec.actions.some((action) => action.id === track.id && action.kind === 'state' && action.id !== 'idle');
  return (
    <section className="timeline" aria-label="재생">
      <div className="transport">
        <button type="button" className="play" onClick={() => player.setPlaying(!playing)}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d={playing ? 'M4 3h3v10H4zM9 3h3v10H9z' : 'M4 2.5 13 8l-9 5.5z'} />
          </svg>
          {playing ? '정지' : '재생'}
        </button>
        <button type="button" aria-label="이전 프레임" title="이전 프레임" onClick={() => player.move(-1)}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 3h2v10H3zM13 3v10L6 8z" />
          </svg>
        </button>
        <button type="button" aria-label="다음 프레임" title="다음 프레임" onClick={() => player.move(1)}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M11 3h2v10h-2zM3 3v10l7-5z" />
          </svg>
        </button>
        <span className="counter" data-testid="counter">
          {frame === null ? '쉬기' : `${frame + 1} / ${track.frames.length}`}
        </span>
        <label>
          속도
          <select value={player.speed} onChange={(event) => player.setSpeed(Number(event.target.value))}>
            {SPEEDS.map((speed) => (
              <option key={speed} value={speed}>
                {speed}배
              </option>
            ))}
          </select>
        </label>
        {isState && (
          <label>
            <input type="checkbox" checked={player.returnsToIdle} onChange={(event) => player.setReturnsToIdle(event.target.checked)} />
            세 번 재생한 뒤 쉬기
          </label>
        )}
      </div>
      <ol className={isGaze ? 'frames gaze' : 'frames'}>
        {track.frames.map(({ cell, duration }, i) => (
          <li key={cell.key} style={isGaze ? undefined : { flexGrow: duration }}>
            <button
              type="button"
              aria-label={cell.label}
              aria-current={frame === i ? 'true' : undefined}
              data-severity={severityAt(issues, cell.row, cell.col)}
              onClick={() => player.select(track.id, i)}
            >
              <PetCanvas bitmap={bitmap} spec={spec} cell={cell} width={isGaze ? 38 : 60} />
              <span>{cell.kind === 'gaze' ? `${cell.degrees}°` : cell.kind === 'neutral' ? '중립' : `${duration}ms`}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
