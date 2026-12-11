export type GeminiErrorKind =
  | 'no_key' | 'auth' | 'permission' | 'model' | 'quota' | 'server' | 'network'
  | 'timeout' | 'bad_image' | 'bad_request' | 'blocked' | 'parse' | 'empty' | 'unknown';

export interface Failure {
  kind: GeminiErrorKind;
  retryable: boolean;
  message: string;
  status?: number;
}

/** Extracts a JSON array from model output (handles ```json fences and {"classes":[...]} wrappers). */
export function extractJsonArray(text: unknown): unknown[] | null {
  if (typeof text !== 'string') return null;
  let t = text.trim();
  if (!t) return null;
  t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const tryParse = (s: string): unknown[] | null => {
    try {
      const v: unknown = JSON.parse(s);
      if (Array.isArray(v)) return v;
      if (v && typeof v === 'object') {
        for (const val of Object.values(v as Record<string, unknown>)) if (Array.isArray(val)) return val;
      }
    } catch { /* fall through */ }
    return null;
  };
  const whole = tryParse(t);
  if (whole) return whole;
  const a = t.indexOf('[');
  const b = t.lastIndexOf(']');
  if (a >= 0 && b > a) return tryParse(t.slice(a, b + 1));
  return null;
}

/** Maps an SDK / network failure to a safe, actionable message. The raw error text is never shown (it could echo secrets). */
export function classifyFailure(err: unknown, model: string): Failure {
  const e = err as { status?: unknown; code?: unknown; name?: unknown; message?: unknown } | null;
  const rawStatus = typeof e?.status === 'number' ? e.status : typeof e?.code === 'number' ? e.code : undefined;
  const msg = typeof e?.message === 'string' ? e.message : '';
  const name = typeof e?.name === 'string' ? e.name : '';
  const status = rawStatus;

  if (status !== undefined) {
    if (status === 401 || (status === 400 && /api[ _-]?key|API_KEY_INVALID/i.test(msg))) {
      return { kind: 'auth', retryable: false, status, message: 'Gemini rejected the API key. Open Settings → Gemini and paste the full key from Google AI Studio again.' };
    }
    if (status === 403) {
      return { kind: /api[ _-]?key/i.test(msg) ? 'auth' : 'permission', retryable: false, status, message: /api[ _-]?key/i.test(msg)
        ? 'Gemini rejected the API key. Open Settings → Gemini and paste the full key from Google AI Studio again.'
        : 'This key is not allowed to use the Gemini API or this model (HTTP 403). Check that the key belongs to a project with the Gemini API enabled.' };
    }
    if (status === 404) {
      return { kind: 'model', retryable: false, status, message: `The model "${model}" was not found for this key (HTTP 404). Change the model in Settings → Gemini.` };
    }
    if (status === 400) {
      if (/model/i.test(msg) && /(not found|not supported|invalid)/i.test(msg)) {
        return { kind: 'model', retryable: false, status, message: `The model "${model}" is not supported (HTTP 400). Change the model in Settings → Gemini.` };
      }
      if (/image|inline|mime|unable to process|payload/i.test(msg)) {
        return { kind: 'bad_image', retryable: false, status, message: 'Gemini could not read that image. Try a sharper, well-lit photo of the whole timetable.' };
      }
      return { kind: 'bad_request', retryable: false, status, message: 'Gemini rejected the request (HTTP 400).' };
    }
    if (status === 408) return { kind: 'timeout', retryable: true, status, message: 'Gemini took too long to answer. Tap Retry.' };
    if (status === 429) return { kind: 'quota', retryable: true, status, message: 'Gemini quota or rate limit reached (HTTP 429). Wait a minute, then tap Retry.' };
    if (status >= 500) {
      return { kind: 'server', retryable: true, status, message: `Gemini is temporarily unavailable (HTTP ${status}). Your image is fine — tap Retry.` };
    }
    return { kind: 'unknown', retryable: false, status, message: `Gemini returned an unexpected error (HTTP ${status}).` };
  }
  if (name === 'AbortError' || /timed out|timeout/i.test(msg)) {
    return { kind: 'timeout', retryable: true, message: 'Gemini took too long to answer. Tap Retry.' };
  }
  if (/network|fetch|connection|offline|ECONN|ENOTFOUND|socket|internet/i.test(msg) || name === 'TypeError') {
    return { kind: 'network', retryable: true, message: 'Could not reach Gemini. Check your internet connection, then tap Retry.' };
  }
  return { kind: 'unknown', retryable: false, message: 'Something went wrong while talking to Gemini.' };
}

/** Extracts one JSON object from model output (handles ```json fences / chatter). */
export function extractJsonObject(text: unknown): Record<string, unknown> | null {
  if (typeof text !== 'string') return null;
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const tryParse = (s: string): Record<string, unknown> | null => {
    try { const v: unknown = JSON.parse(s); return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null; } catch { return null; }
  };
  const whole = tryParse(t);
  if (whole) return whole;
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  return a >= 0 && b > a ? tryParse(t.slice(a, b + 1)) : null;
}
