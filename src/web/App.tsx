import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { findCell, getSpec, v3, type PetSpec } from '../spec/index.ts';
import { GAZE_TRACK, locateCell } from '../spec/playback.ts';
import type { CharacterSummary, Issue, SheetOrigin } from '../studio/report.ts';
import { ActionList } from './ActionList.tsx';
import { sheetStamp, useCharacters, usePlayer, useSheet } from './hooks.ts';
import { PetCanvas } from './PetCanvas.tsx';
import { SheetView, type CellPosition } from './SheetView.tsx';
import { SidePanel } from './SidePanel.tsx';
import { Stage, type Backdrop } from './Stage.tsx';
import { Timeline } from './Timeline.tsx';

/** 데스크톱에 띄웠을 때의 크기를 가늠하는 표시 폭(px) */
const SIZES = [
  { width: 112, label: '작게(112px)' },
  { width: 192, label: '원본 크기' },
  { width: 384, label: '2배' },
];

const BACKDROPS: Array<{ value: Backdrop; label: string }> = [
  { value: 'light', label: '밝게' },
  { value: 'dark', label: '어둡게' },
  { value: 'checker', label: '투명' },
];

const ORIGINS: Array<{ value: SheetOrigin; label: string }> = [
  { value: 'build', label: '빌드 결과' },
  { value: 'zip', label: '내보낸 ZIP' },
];

/** 캐릭터를 바꿔도 그대로 두는 보기 설정 */
interface ViewSettings {
  view: 'stage' | 'sheet';
  backdrop: Backdrop;
  width: number;
}

export function App() {
  const { characters, error, revision, refresh } = useCharacters();
  // 새로 고쳐도 보던 캐릭터가 남도록 주소에 적어 둔다.
  const [picked, setPicked] = useState<string | null>(() => window.location.hash.slice(1) || null);
  const [settings, setSettings] = useState<ViewSettings>({ view: 'stage', backdrop: 'light', width: 192 });
  useEffect(() => {
    const follow = () => setPicked(window.location.hash.slice(1) || null);
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);
  const pick = (id: string) => {
    setPicked(id);
    window.history.replaceState(null, '', `#${id}`);
  };
  const current = characters?.find((item) => item.id === picked) ?? characters?.[0] ?? null;

  return (
    <div className="app">
      <header>
        <p className="wordmark">Dot Pets Studio</p>
        {characters && characters.length > 0 && (
          <div className="roster" role="group" aria-label="캐릭터">
            {characters.map((item) => (
              <button
                type="button"
                key={item.id}
                aria-pressed={item.id === current?.id}
                onClick={() => pick(item.id)}
              >
                <Portrait character={item} revision={revision} />
                {item.displayName}
              </button>
            ))}
          </div>
        )}
      </header>
      {error && (
        <p className="banner" role="alert">
          {error}
        </p>
      )}
      {characters?.length === 0 && (
        <p className="empty">
          캐릭터가 없습니다. 터미널에서 <code>npm run pet new my-pet</code>을 실행하면 여기에 나타납니다.
        </p>
      )}
      {current?.problem && (
        <p className="banner" role="alert">
          {current.id}: {current.problem}
        </p>
      )}
      {current && !current.problem && (
        <Workbench
          key={current.id}
          character={current}
          revision={revision}
          refresh={refresh}
          settings={settings}
          onSettings={(change) => setSettings((value) => ({ ...value, ...change }))}
        />
      )}
    </div>
  );
}

function Portrait({ character, revision }: { character: CharacterSummary; revision: number }) {
  const { sheet, report, error } = useSheet(character.id, 'build', sheetStamp(character, 'build'), revision);
  let state: { kind: 'error' | 'empty'; label: string } | null = null;
  if (character.problem) state = { kind: 'error', label: '설정 오류' };
  else if (!character.build) state = { kind: 'empty', label: '빌드 전' };
  else if (error || report?.ok === false) state = { kind: 'error', label: '검사 오류' };
  const spec = sheet && getSpec(character.specVersion);
  return (
    <span
      className="portrait"
      data-state={state?.kind}
      role={state ? 'img' : undefined}
      aria-label={state?.label}
      title={state?.label}
    >
      {sheet && spec && <PetCanvas bitmap={sheet.bitmap} spec={spec} cell={spec.gaze.neutral} width={36} />}
    </span>
  );
}

interface WorkbenchProps {
  character: CharacterSummary;
  revision: number;
  refresh: () => void;
  settings: ViewSettings;
  onSettings: (change: Partial<ViewSettings>) => void;
}

function Workbench({ character, revision, refresh, settings, onSettings }: WorkbenchProps) {
  const { view, backdrop, width } = settings;
  const mainRef = useRef<HTMLElement>(null);
  const spec: PetSpec = useMemo(() => getSpec(character.specVersion || v3.version), [character.specVersion]);
  const player = usePlayer(spec);
  const [wantedOrigin, setOrigin] = useState<SheetOrigin>('build');
  /** 비워 두는 칸은 동작에 속하지 않아 따로 기억한다. */
  const [unusedCell, setUnusedCell] = useState<CellPosition | null>(null);

  const origin: SheetOrigin = character.zip ? wantedOrigin : 'build';
  const { sheet, report, error } = useSheet(character.id, origin, sheetStamp(character, origin), revision);
  /** 같은 칸을 다시 골라도 그 자리로 데려가도록 고른 횟수를 센다. */
  const [reveal, setReveal] = useState(0);

  const selectTrack = (id: string) => {
    setReveal((value) => value + 1);
    setUnusedCell(null);
    // 시선은 포인터가 움직이므로 저절로 재생하지 않는다.
    player.select(id, 0, id !== GAZE_TRACK);
    // 좁은 화면에서는 동작 목록이 무대보다 아래에 있어, 고른 동작이 보이게 올려 준다.
    mainRef.current?.querySelector('.stage')?.scrollIntoView({ block: 'nearest' });
  };

  const selectCell = (position: CellPosition) => {
    const cell = findCell(spec, position.row, position.col);
    if (!cell) {
      setUnusedCell(position);
      return;
    }
    setUnusedCell(null);
    const { track, frame } = locateCell(spec, cell);
    player.select(track, frame);
  };

  const pickIssue = (issue: Issue) => {
    if (issue.row === undefined || issue.col === undefined) return;
    setReveal((value) => value + 1);
    onSettings({ view: 'sheet' });
    selectCell({ row: issue.row, col: issue.col });
  };

  let main: ReactNode;
  if (error) {
    main = (
      <p className="empty" role="alert">
        {error}
      </p>
    );
  } else if (!character.build && origin === 'build') {
    main = <p className="empty">아직 빌드하지 않았습니다. 빌드를 누르면 시트를 만듭니다.</p>;
  } else if (!sheet) {
    main = <p className="empty">시트를 읽는 중입니다.</p>;
  } else if (sheet.bitmap.width !== spec.width || sheet.bitmap.height !== spec.height) {
    main = (
      <p className="empty">
        시트 크기가 {sheet.bitmap.width}×{sheet.bitmap.height}라서 칸을 나눌 수 없습니다. {spec.width}×{spec.height} 크기로 다시 만들어 주세요.
      </p>
    );
  } else {
    const { issues } = sheet.report;
    main = (
      <>
        {view === 'stage' ? (
          <Stage
            bitmap={sheet.bitmap}
            spec={spec}
            player={player}
            width={width}
            backdrop={backdrop}
            name={character.displayName}
            issues={issues}
          />
        ) : (
          <SheetView
            bitmap={sheet.bitmap}
            spec={spec}
            issues={issues}
            selected={unusedCell ?? player.step.cell}
            reveal={reveal}
            playing={player.playing && !unusedCell}
            backdrop={backdrop}
            onSelect={selectCell}
          />
        )}
        {unusedCell ? (
          <p className="timeline unused-note">
            {unusedCell.row}행 {unusedCell.col}열은 v{spec.version} 규격에서 투명하게 비워 두는 칸입니다.
          </p>
        ) : (
          <Timeline bitmap={sheet.bitmap} spec={spec} player={player} issues={issues} />
        )}
      </>
    );
  }

  return (
    <div className="workbench">
      <ActionList spec={spec} selected={player.track.id} onSelect={selectTrack} />
      <main ref={mainRef}>
        <div className="toolbar">
          <Choice label="보기" value={view} onChange={(value) => onSettings({ view: value })} options={[{ value: 'stage', label: '무대' }, { value: 'sheet', label: '전체 시트' }]} />
          <Choice label="배경" value={backdrop} onChange={(value) => onSettings({ backdrop: value })} options={BACKDROPS} />
          {view === 'stage' && (
            <Choice label="크기" value={width} onChange={(value) => onSettings({ width: value })} options={SIZES.map((size) => ({ value: size.width, label: size.label }))} />
          )}
          {character.zip && <Choice label="파일" value={origin} onChange={setOrigin} options={ORIGINS} />}
        </div>
        {main}
      </main>
      <SidePanel
        character={character}
        origin={origin}
        report={report}
        onChanged={refresh}
        onPickIssue={pickIssue}
      />
    </div>
  );
}

interface ChoiceProps<T extends string | number> {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
}

function Choice<T extends string | number>({ label, value, options, onChange }: ChoiceProps<T>) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map((option) => (
        <button type="button" key={option.value} aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}
