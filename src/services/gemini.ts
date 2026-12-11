import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { classifyFailure, extractJsonArray, Failure, GeminiErrorKind } from '../logic/ai';
import { AiAnalysis } from '../types';
import { parseAnalysis } from '../logic/report';
import { PreparedImage } from '../logic/image';
import { getApiKey } from './secureKey';
import { envModel } from './secureKey';

export const DEFAULT_MODEL = 'gemini-4-hydrogen';
const REQUEST_TIMEOUT_MS = 60_000;
const MAX_ATTEMPTS = 3; // 1 try + 2 retries, only for temporary errors

export class GeminiError extends Error {
  kind: GeminiErrorKind;
  retryable: boolean;
  status?: number;
  constructor(f: Failure) {
    super(f.message);
    this.name = 'GeminiError';
    this.kind = f.kind;
    this.retryable = f.retryable;
    this.status = f.status;
  }
}

export function resolveModel(settingsModel?: string): string {
  return (settingsModel && settingsModel.trim()) || envModel() || DEFAULT_MODEL;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error('Request timed out'), { name: 'AbortError' })), ms);
  });
  try {
    return await Promise.race([p, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function generate(
  apiKey: string,
  model: string,
  parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>
): Promise<string> {
  let last: Failure | null = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const response = await withTimeout(
        ai.models.generateContent({
          model,
          contents: [{ role: 'user', parts }],
          config: {
            temperature: 0.1,
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
        REQUEST_TIMEOUT_MS
      );
      const text = response.text;
      if (typeof text === 'string' && text.trim()) return text;
      const block = response.promptFeedback?.blockReason;
      if (block) throw new GeminiError({ kind: 'blocked', retryable: false, message: 'Gemini declined to process this content.' });
      throw new GeminiError({ kind: 'empty', retryable: true, message: 'Gemini returned an empty answer. Tap Retry.' });
    } catch (err) {
      if (err instanceof GeminiError && !err.retryable) throw err;
      const f: Failure =
        err instanceof GeminiError ? { kind: err.kind, retryable: err.retryable, message: err.message, status: err.status } : classifyFailure(err, model);
      last = f;
      if (!f.retryable || attempt === MAX_ATTEMPTS) break;
      await sleep(900 * attempt);
    }
  }
  throw new GeminiError(last ?? { kind: 'unknown', retryable: false, message: 'Something went wrong while talking to Gemini.' });
}

async function requireKey(): Promise<string> {
  const { key } = await getApiKey();
  if (!key) {
    throw new GeminiError({ kind: 'no_key', retryable: false, message: 'No Gemini API key yet. Add one in Settings → Gemini.' });
  }
  return key;
}

const TIMETABLE_PROMPT = `You read photos of a university/school weekly timetable.
Return ONLY a JSON array. Each element is ONE class on ONE weekday:
{"day":"Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday","subject":"...","startTime":"HH:MM","endTime":"HH:MM","room":"...","instructor":"..."}
Rules:
- Use full English weekday names. If a class meets on several days, output one element per day.
- Times in 24-hour HH:MM (5 PM = "17:00", 9 AM = "09:00", 12:42 = "12:42").
- Read every class you can see. Do NOT invent classes, times or rooms.
- If a value is not legible, use an empty string for it. Never guess a time.
- room and instructor are optional: use "" when absent.
- If the picture contains no timetable, return [].`;

export async function parseTimetableImage(image: PreparedImage, settingsModel?: string): Promise<unknown[]> {
  const apiKey = await requireKey();
  const model = resolveModel(settingsModel);
  const text = await generate(apiKey, model, [
    { inlineData: { mimeType: image.mimeType, data: image.data } },
    { text: TIMETABLE_PROMPT },
  ]);
  const rows = extractJsonArray(text);
  if (!rows) throw new GeminiError({ kind: 'parse', retryable: true, message: 'Gemini answered in an unexpected format. Tap Retry.' });
  return rows;
}

const ROUTINE_PROMPT = `Convert the user's text into daily routine tasks.
Return ONLY a JSON array of {"title":"...","time":"HH:MM","category":"bag|study|health|personal"}.
Rules: keep quantities in titles ("10 pushups" stays "10 pushups"); time is 24-hour HH:MM from what the user wrote
("7pm" = "19:00"). If the user gave no time for a task use an empty string — never invent one.
category: bag = packing/bag items, study = studying/reading/homework, health = exercise/meals/medicine/sleep, else personal.`;

export async function parseRoutineText(userText: string, settingsModel?: string): Promise<unknown[]> {
  const apiKey = await requireKey();
  const model = resolveModel(settingsModel);
  const text = await generate(apiKey, model, [{ text: `${ROUTINE_PROMPT}\n\nUser text:\n${userText}` }]);
  const rows = extractJsonArray(text);
  if (!rows) throw new GeminiError({ kind: 'parse', retryable: true, message: 'Gemini answered in an unexpected format. Tap Retry.' });
  return rows;
}

/** Verifies a key (not necessarily the saved one) with a tiny request. Never logs or echoes the key. */
export async function verifyApiKey(apiKey: string, settingsModel?: string): Promise<void> {
  const model = resolveModel(settingsModel);
  await generate(apiKey, model, [{ text: 'Reply with the JSON {"ok":true}' }]);
}

export interface AnalysisImage { label: string; mimeType: 'image/jpeg'; data: string }
/** Month analysis: numbers + (optionally) before/after progress photos. Throws GeminiError; never returns made-up text. */
export async function analyzeMonth(prompt: string, images: AnalysisImage[], settingsModel?: string): Promise<AiAnalysis> {
  const apiKey = await requireKey();
  const model = resolveModel(settingsModel);
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  for (const im of images) { parts.push({ text: im.label }); parts.push({ inlineData: { mimeType: im.mimeType, data: im.data } }); }
  parts.push({ text: prompt });
  const text = await generate(apiKey, model, parts);
  const a = parseAnalysis(text);
  if (!a) throw new GeminiError({ kind: 'parse', retryable: true, message: 'Gemini answered in an unexpected format. Tap Retry.' });
  return a;
}
