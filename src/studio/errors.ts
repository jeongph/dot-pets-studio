/** 사용자가 고칠 수 있는 문제. CLI와 화면은 스택 없이 메시지만 보여 준다. */
export class StudioError extends Error {
  override name = 'StudioError';
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
