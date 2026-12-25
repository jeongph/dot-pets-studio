import type { CharacterSummary, OfficialReport, Report, SheetOrigin } from '../studio/report.ts';

async function request(path: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`/api/characters${path}`, { cache: 'no-store', ...init });
  } catch {
    throw new Error('개발 서버에 연결할 수 없습니다. npm run dev가 켜져 있는지 확인해 주세요.');
  }
  if (response.ok) return response;
  const body = (await response.json().catch(() => null)) as { message?: string } | null;
  throw new Error(body?.message ?? `요청이 실패했습니다(${response.status}).`);
}

const post = async <T>(path: string) => (await (await request(path, { method: 'POST' })).json()) as T;

export const client = {
  list: async () => (await (await request('')).json()) as CharacterSummary[],
  sheet: async (id: string, from: SheetOrigin) => (await request(`/${id}/sheet?from=${from}`)).blob(),
  report: async (id: string, from: SheetOrigin) => (await (await request(`/${id}/report?from=${from}`)).json()) as Report,
  build: (id: string) => post<{ ok: true }>(`/${id}/build`),
  pack: (id: string) => post<{ path: string; bytes: number }>(`/${id}/pack`),
  official: (id: string, from: SheetOrigin) => post<OfficialReport>(`/${id}/official?from=${from}`),
  zipUrl: (id: string) => `/api/characters/${id}/zip`,
};

export const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
