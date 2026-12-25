import type { Issue } from '../studio/report.ts';

export function severityAt(issues: Issue[], row: number, col: number): Issue['severity'] | undefined {
  const here = issues.filter((issue) => issue.row === row && issue.col === col);
  if (here.some((issue) => issue.severity === 'error')) return 'error';
  return here.length > 0 ? 'warning' : undefined;
}
