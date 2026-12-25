import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PetSpec } from '../spec/index.ts';
import { createProgram, getTrack, nextPosition } from '../spec/playback.ts';
import type { CharacterSummary, Report, SheetOrigin } from '../studio/report.ts';
import { client, errorText } from './client.ts';

/** 캐릭터 목록. 파일이 바뀌면 서버가 알려 주고, 목록에 든 stamp가 달라진 시트만 다시 읽는다. */
export function useCharacters() {
  const [characters, setCharacters] = useState<CharacterSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    client.list().then(
      (list) => {
        if (!active) return;
        setCharacters(list);
        setError(null);
      },
      (cause: unknown) => active && setError(errorText(cause)),
    );
    return () => {
      active = false;
    };
  }, [revision]);

  useEffect(() => {
    import.meta.hot?.on('pets:changed', refresh);
    return () => import.meta.hot?.off('pets:changed', refresh);
  }, [refresh]);

  return { characters, error, revision, refresh };
}

export interface LoadedSheet {
  bitmap: ImageBitmap;
  report: Report;
}

/** 이 값이 달라지면 시트나 검사 결과가 달라졌다는 뜻이다. */
export function sheetStamp({ build, zip }: CharacterSummary, origin: SheetOrigin): string | null {
  if (origin === 'zip') return zip && zip.version;
  return build && [build.builtAt, build.version, build.stale].join('/');
}

interface SheetState {
  /** 그림까지 읽었을 때만 있다. */
  sheet: LoadedSheet | null;
  /** 그림이 깨져 보여 줄 수 없어도 무엇이 문제인지는 알 수 있다. */
  report: Report | null;
  error: string | null;
}

const EMPTY: SheetState = { sheet: null, report: null, error: null };

async function loadSheet(id: string, origin: SheetOrigin): Promise<SheetState> {
  const picture = client.sheet(id, origin).then((blob) =>
    createImageBitmap(blob).catch(() => {
      throw new Error('시트 파일이 깨져 그림을 보여 줄 수 없습니다. 자체 검사 결과를 확인해 주세요.');
    }),
  );
  const [bitmap, report] = await Promise.allSettled([picture, client.report(id, origin)]);
  if (bitmap.status === 'fulfilled' && report.status === 'fulfilled') {
    return { sheet: { bitmap: bitmap.value, report: report.value }, report: report.value, error: null };
  }
  if (bitmap.status === 'fulfilled') bitmap.value.close();
  const failed = bitmap.status === 'rejected' ? bitmap : (report as PromiseRejectedResult);
  return { sheet: null, report: report.status === 'fulfilled' ? report.value : null, error: errorText(failed.reason) };
}

/** 저장된 WebP를 다시 받아 그림과 검사 결과를 함께 준비한다. stamp가 null이면 읽을 파일이 없다. */
export function useSheet(id: string, origin: SheetOrigin, stamp: string | null, revision: number) {
  const [state, setState] = useState<(SheetState & { key: string }) | null>(null);
  const key = `${id}/${origin}`;
  // 읽지 못했을 때는 목록이 갱신될 때마다 다시 시도한다.
  const retry = state?.key === key && state.error ? revision : 0;

  useEffect(() => {
    if (stamp === null) return;
    let active = true;
    void loadSheet(id, origin).then((loaded) => {
      if (active) setState({ key, ...loaded });
      else loaded.sheet?.bitmap.close();
    });
    return () => {
      active = false;
    };
  }, [id, origin, stamp, retry, key]);

  // 다른 캐릭터의 그림이 잠깐이라도 보이지 않게 한다.
  // 결과물이 사라졌을 때도 이전 내용이 남지 않게 한다.
  return stamp !== null && state?.key === key ? state : EMPTY;
}

const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function usePlayer(spec: PetSpec) {
  const [trackId, setTrackId] = useState('idle');
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(() => !prefersStill());
  const [speed, setSpeed] = useState(1);
  const [returnsToIdle, setReturnsToIdleState] = useState(false);

  const track = useMemo(() => getTrack(spec, trackId), [spec, trackId]);
  const program = useMemo(() => createProgram(spec, trackId, returnsToIdle), [spec, trackId, returnsToIdle]);
  const step = program.steps[position] ?? program.steps[0]!;
  const resting = position >= program.ownLength;
  const frame = resting ? null : position % track.frames.length;

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setPosition((value) => nextPosition(program, value)), step.duration / speed);
    return () => clearTimeout(timer);
  }, [playing, program, position, step, speed]);

  const select = useCallback((id: string, at = 0, play = false) => {
    setTrackId(id);
    setPosition(at);
    setPlaying(play);
  }, []);

  const move = useCallback(
    (delta: number) => {
      const count = track.frames.length;
      setPlaying(false);
      setPosition((value) => ((value % count) + delta + count) % count);
    },
    [track],
  );

  const setReturnsToIdle = useCallback((value: boolean) => {
    setReturnsToIdleState(value);
    setPosition(0);
  }, []);

  return { track, step, frame, resting, playing, speed, returnsToIdle, select, move, setPlaying, setSpeed, setReturnsToIdle };
}

export type Player = ReturnType<typeof usePlayer>;

/** 켜져 있는 동안 화면 갱신마다 지난 시간(ms)을 돌려준다. */
export function useElapsed(running: boolean, speed: number): number {
  const [elapsed, setElapsed] = useState(0);
  const speedRef = useRef(speed);
  speedRef.current = speed;
  useEffect(() => {
    if (!running) return;
    let request = 0;
    let last = performance.now();
    let total = 0;
    setElapsed(0);
    const tick = (now: number) => {
      total += (now - last) * speedRef.current;
      last = now;
      setElapsed(total);
      request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [running]);
  return elapsed;
}
