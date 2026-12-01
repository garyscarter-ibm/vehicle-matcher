import { inject, Injectable } from '@angular/core';
import { AuthPort } from './auth/auth.port';
import { PORTAL_FETCH, RuntimeConfigService } from './auth/runtime-config';

export interface RunPulse { readonly runId: string; readonly clockVersion: number }
export type RunPulseResult = { readonly status: 'ok'; readonly value: RunPulse }
  | { readonly status: 'stale-run' | 'unavailable' | 'signed-out' };
const timeoutMs = 5_000;
const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const unavailable: RunPulseResult = { status: 'unavailable' };

/** Reads the server's run clock so a separate client's changes are noticed. Never renews tokens. */
@Injectable({ providedIn: 'root' })
export class RunPulseClient {
  private readonly auth = inject(AuthPort);
  private readonly config = inject(RuntimeConfigService);
  private readonly fetcher = inject(PORTAL_FETCH);

  async read(): Promise<RunPulseResult> {
    const state = this.auth.state();
    if (state.status !== 'ready') return { status: 'signed-out' };
    const { subject, environmentId } = state.context;
    const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const config = await this.config.load();
      const token = await this.auth.getAccessToken();
      if (!token || /\s/.test(token) || config.environmentId !== environmentId) return unavailable;
      const response = await this.fetcher(`${config.apiBaseUrl.replace(/\/+$/, '')}/run/pulse`, { method: 'GET', credentials: 'omit',
        cache: 'no-store', redirect: 'error', signal: controller.signal, headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } });
      let body: unknown; try { body = await response.json(); } catch { body = null; }
      const now = this.auth.state();
      if (now.status !== 'ready' || now.context.subject !== subject || now.context.environmentId !== environmentId) return { status: 'signed-out' };
      if (response.status === 401 || response.status === 403) return { status: 'signed-out' };
      if (response.status === 409) return object(body) && body['status'] === 'stale-run' ? { status: 'stale-run' } : unavailable;
      const value = object(body) && response.status === 200 && body['status'] === 'ok' ? body['value'] : null;
      if (!object(value) || typeof value['runId'] !== 'string' || !value['runId'] || value['runId'].length > 128
        || !Number.isSafeInteger(value['clockVersion']) || (value['clockVersion'] as number) < 0) return unavailable;
      return { status: 'ok', value: { runId: value['runId'], clockVersion: value['clockVersion'] as number } };
    } catch { return unavailable; }
    finally { clearTimeout(timer); }
  }
}
