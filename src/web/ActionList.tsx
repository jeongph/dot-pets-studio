import type { ActionSpec, PetSpec } from '../spec/index.ts';
import { GAZE_TRACK } from '../spec/playback.ts';

interface Props {
  spec: PetSpec;
  selected: string;
  onSelect: (id: string) => void;
}

/** 이동 동작은 화면 방향 그대로 3×3 자리에 놓는다. */
const PAD = [315, 0, 45, 270, null, 90, 225, 180, 135] as const;

export function ActionList({ spec, selected, onSelect }: Props) {
  const states = spec.actions.filter((action) => action.kind === 'state');
  const byHeading = (heading: number): ActionSpec =>
    spec.actions.find((action) => action.id === spec.headings.get(heading))!;
  return (
    <nav className="actions" aria-label="동작">
      <button type="button" className="action" aria-pressed={selected === GAZE_TRACK} onClick={() => onSelect(GAZE_TRACK)}>
        <strong>시선</strong>
        <span>포인터를 따라 16방향</span>
      </button>
      <h2>상태</h2>
      {states.map((action) => (
        <button
          type="button"
          key={action.id}
          className="action"
          aria-pressed={selected === action.id}
          onClick={() => onSelect(action.id)}
        >
          <strong>{action.label}</strong>
          <span>{action.hint}</span>
        </button>
      ))}
      <h2>이동</h2>
      <div className="pad">
        {PAD.map((heading) => {
          if (heading === null) return <span key="center" />;
          const action = byHeading(heading);
          return (
            <button
              type="button"
              key={action.id}
              aria-label={action.label}
              title={action.label}
              aria-pressed={selected === action.id}
              onClick={() => onSelect(action.id)}
            >
              <svg viewBox="0 0 16 16" style={{ rotate: `${heading}deg` }} aria-hidden="true">
                <path d="M8 2.5v11M3.5 7 8 2.5 12.5 7" />
              </svg>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
