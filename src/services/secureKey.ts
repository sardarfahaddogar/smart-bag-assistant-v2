import * as SecureStore from 'expo-secure-store';

const KEY_NAME = 'smartbag.gemini.apiKey.v1';

export type KeySource = 'saved' | 'env' | 'none';

let memoryKey: string | null = null; // used only if the Keychain is unavailable in this session

/** Light sanity check only — Google does not guarantee a key prefix, so none is required. */
export function validateKeyFormat(raw: string): { ok: boolean; key: string; problem?: string } {
  const key = raw.trim();
  if (!key) return { ok: false, key, problem: 'Paste your Gemini API key.' };
  if (/\s/.test(key)) return { ok: false, key, problem: 'The key must not contain spaces or line breaks.' };
  if (!/^[\x21-\x7e]+$/.test(key)) return { ok: false, key, problem: 'The key contains unsupported characters.' };
  if (key.length < 12) return { ok: false, key, problem: 'That looks too short to be an API key.' };
  return { ok: true, key };
}

function envKey(): string {
  // Must stay a literal property access so Expo can inline it at bundle time.
  const v = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
  return typeof v === 'string' ? v.trim() : '';
}

export function envModel(): string {
  const v = process.env.EXPO_PUBLIC_GEMINI_MODEL;
  return typeof v === 'string' ? v.trim() : '';
}

export async function saveApiKey(key: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(KEY_NAME, key);
    memoryKey = null;
  } catch {
    memoryKey = key; // keep it for this session only; never fall back to plaintext AsyncStorage
    throw new Error('Secure storage is unavailable, so the key is only kept until you close the app.');
  }
}

export async function clearApiKey(): Promise<void> {
  memoryKey = null;
  try {
    await SecureStore.deleteItemAsync(KEY_NAME);
  } catch { /* nothing to delete */ }
}

export async function getApiKey(): Promise<{ key: string; source: KeySource }> {
  try {
    const stored = await SecureStore.getItemAsync(KEY_NAME);
    if (stored && stored.trim()) return { key: stored.trim(), source: 'saved' };
  } catch { /* fall through */ }
  if (memoryKey) return { key: memoryKey, source: 'saved' };
  const e = envKey();
  if (e) return { key: e, source: 'env' };
  return { key: '', source: 'none' };
}
