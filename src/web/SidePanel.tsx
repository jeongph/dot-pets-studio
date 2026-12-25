import { useEffect, useState } from 'react';
import type { CharacterSummary, Issue, OfficialReport, Report, SheetOrigin } from '../studio/report.ts';
import { client, errorText } from './client.ts';

interface Props {
  character: CharacterSummary;
  origin: SheetOrigin;
  report: Report | null;
  onChanged: () => void;
  onPickIssue: (issue: Issue) => void;
}

const kilobytes = (bytes: number) => `${(bytes / 1024).toFixed(1)}KB`;

export function SidePanel({ character, origin, report, onChanged, onPickIssue }: Props) {
  const [busy, setBusy] = useState<'build' | 'pack' | null>(null);
  const [failure, setFailure] = useState<{ kind: 'build' | 'pack'; message: string; output: string } | null>(null);
  const { id, build, zip } = character;
  // 다른 곳에서 빌드에 성공했으면 그 전의 실패 문구는 맞지 않는다.
  const output = `${build?.builtAt}/${build?.version}`;

  const run = async (kind: 'build' | 'pack') => {
    setBusy(kind);
    setFailure(null);
    try {
      await client[kind](id);
    } catch (error) {
      setFailure({ kind, message: errorText(error), output });
    } finally {
      setBusy(null);
      onChanged();
    }
  };

  // 내보내기는 언제나 빌드본을 기준으로 한다. ZIP을 보고 있을 때는 서버가 다시 검사한다.
  const needsBuild = !build || build.stale !== null;
  const buildLabel = build ? '다시 빌드' : '빌드';
  const blocked = needsBuild || (origin === 'build' && report !== null && !report.ok);
  const failed = (kind: 'build' | 'pack') =>
    failure?.kind === kind &&
    failure.output === output && (
      <p className="failure" role="alert">
        {failure.message}
      </p>
    );
  return (
    <aside className="side">
      <section>
        <h1>{character.displayName}</h1>
        <p>{character.description}</p>
        <dl>
          <dt>제작 방식</dt>
          <dd>{character.sourceLabel}</dd>
          <dt>규격</dt>
          <dd>데스크톱 v{character.specVersion}</dd>
          <dt>빌드</dt>
          <dd>{build?.builtAt ? new Date(build.builtAt).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }) : build ? '기록 없음' : '아직 없음'}</dd>
        </dl>
        {build?.stale && <p className="notice">{build.stale} 다시 빌드해야 내보낼 수 있습니다.</p>}
        <button type="button" className={needsBuild ? 'primary' : undefined} disabled={busy !== null} onClick={() => run('build')}>
          {busy === 'build' ? '빌드하는 중' : buildLabel}
        </button>
        {failed('build')}
      </section>

      {report && <Checks report={report} origin={origin} onPickIssue={onPickIssue} />}
      {/* 파일 내용이 바뀌었을 때만 이전 확인 결과를 지운다. */}
      {report && <Official key={`${id}/${origin}/${report.sheet?.sha256}/${build?.builtAt}`} id={id} origin={origin} />}

      <section>
        <h2>설치용 ZIP</h2>
        <button type="button" className={blocked ? undefined : 'primary'} disabled={busy !== null || blocked} onClick={() => run('pack')}>
          {busy === 'pack' ? 'ZIP 만드는 중' : 'ZIP 만들기'}
        </button>
        {blocked && <p className="hint">{needsBuild ? `먼저 ${buildLabel}를 눌러 주세요.` : '오류를 고치면 만들 수 있습니다.'}</p>}
        {failed('pack')}
        {zip && (
          <>
            <p className="path">{zip.path}</p>
            <p className="hint">
              {kilobytes(zip.bytes)}, {!build ? '비교할 빌드 없음' : zip.matchesBuild ? '지금 빌드와 같은 내용' : '지금 빌드와 다른 이전 내용'}
            </p>
            <a href={client.zipUrl(id)} download>
              ZIP 내려받기
            </a>
          </>
        )}
      </section>
    </aside>
  );
}

function Checks({ report, origin, onPickIssue }: { report: Report; origin: SheetOrigin; onPickIssue: (issue: Issue) => void }) {
  const errors = report.issues.filter((issue) => issue.severity === 'error');
  const warnings = report.issues.filter((issue) => issue.severity === 'warning');
  return (
    <section>
      <h2>자체 검사</h2>
      <p className={report.ok ? 'verdict pass' : 'verdict fail'} data-testid="verdict">
        {report.ok ? '통과' : `오류 ${errors.length}개`}
        {warnings.length > 0 && <span>, 확인할 점 {warnings.length}개</span>}
      </p>
      {report.sheet && (
        <p className="hint">
          {origin === 'zip' ? 'ZIP 안의' : '빌드한'} WebP {report.sheet.width}×{report.sheet.height},{' '}
          {report.sheet.lossless ? '무손실' : '손실 압축'}, {kilobytes(report.sheet.bytes)}
        </p>
      )}
      {report.issues.length > 0 && (
        <ul className="issues">
          {[...errors, ...warnings].map((issue, i) => (
            <li key={i} data-severity={issue.severity}>
              {issue.row !== undefined && issue.col !== undefined ? (
                <button type="button" onClick={() => onPickIssue(issue)}>
                  {issue.message}
                </button>
              ) : (
                issue.message
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const STATUS = { passed: '통과', failed: '실패', skipped: '건너뜀' };

/** 파이썬을 띄우는 검사라 사용자가 누를 때만 실행한다. */
function Official({ id, origin }: { id: string; origin: SheetOrigin }) {
  const [state, setState] = useState<{ busy: boolean; report: OfficialReport | null; error: string | null }>({
    busy: false,
    report: null,
    error: null,
  });
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (run === 0) return;
    let active = true;
    setState({ busy: true, report: null, error: null });
    client.official(id, origin).then(
      (report) => active && setState({ busy: false, report, error: null }),
      (error: unknown) => active && setState({ busy: false, report: null, error: errorText(error) }),
    );
    return () => {
      active = false;
    };
  }, [run, id, origin]);

  const { busy, report, error } = state;
  return (
    <section>
      <h2>공식 도구</h2>
      <button type="button" disabled={busy} onClick={() => setRun((value) => value + 1)}>
        {busy ? '확인하는 중' : 'hatch-pet으로 확인'}
      </button>
      {error && (
        <p className="failure" role="alert">
          {error}
        </p>
      )}
      {!report && !error && !busy && <p className="hint">아직 확인하지 않았습니다. 자체 검사와는 별개입니다.</p>}
      {report && !report.available && <p className="hint">{report.reason} 자체 검사와 미리보기는 그대로 쓸 수 있습니다.</p>}
      {report?.available && (
        <ul className="official" data-testid="official">
          {report.checks.map((check) => (
            <li key={check.name} data-status={check.status}>
              <strong>{STATUS[check.status]}</strong> <code>{check.name}</code>
              <p>{check.detail}</p>
              {check.warnings.length > 0 && (
                <details>
                  <summary>확인할 곳 보기</summary>
                  <ul>
                    {check.warnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
