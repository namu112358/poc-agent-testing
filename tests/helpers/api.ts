// createApp().request() を呼ぶ補助関数。
import { createApp } from '../../src/server/app';
import type { DayInfo, DayView, Status } from '../../src/domain/types';

export interface Res<T> {
  status: number;
  contentType: string;
  body: T;
}

export interface ErrorBody {
  error: { code: string; message: string };
}

export function newClient() {
  const app = createApp();

  async function call<T>(method: string, path: string, body?: unknown, raw?: string): Promise<Res<T>> {
    const init: RequestInit = { method };
    if (raw !== undefined || body !== undefined) {
      init.headers = { 'Content-Type': 'application/json' };
      init.body = raw ?? JSON.stringify(body);
    }
    const res = await app.request(path, init);
    return {
      status: res.status,
      contentType: res.headers.get('content-type') ?? '',
      body: (await res.json()) as T,
    };
  }

  return {
    call,
    status: () => call<Status>('GET', '/api/status'),
    days: () => call<DayInfo[]>('GET', '/api/days'),
    day: (date: string) => call<DayView>('GET', `/api/days/${date}`),
    dayError: (date: string) => call<ErrorBody>('GET', `/api/days/${date}`),
    putSettings: <T = { mode: string; reservePercent: number }>(body: unknown) => call<T>('PUT', '/api/settings', body),
    putSettingsRaw: (raw: string) => call<ErrorBody>('PUT', '/api/settings', undefined, raw),
    advance: <T = Status>(body: unknown) => call<T>('POST', '/api/admin/advance', body),
    advanceRaw: (raw: string) => call<ErrorBody>('POST', '/api/admin/advance', undefined, raw),
    reset: <T = Status>(body?: unknown) => call<T>('POST', '/api/admin/reset', body),
  };
}

export type Client = ReturnType<typeof newClient>;
