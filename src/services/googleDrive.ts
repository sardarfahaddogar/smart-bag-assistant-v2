import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import {
  BACKUP_FILE, base64Url, buildAuthUrl, buildMultipart, clientIdValid, formBody, parseAuthRedirect, redirectUriFor, TOKEN_ENDPOINT,
} from '../logic/google';

const REFRESH_KEY = 'smartbag.google.refresh.v1';
const EMAIL_KEY = 'smartbag.google.email.v1';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

export class DriveError extends Error {
  kind: 'config' | 'cancelled' | 'auth' | 'network' | 'quota' | 'server' | 'not_found' | 'unknown';
  constructor(kind: DriveError['kind'], message: string) { super(message); this.name = 'DriveError'; this.kind = kind; }
}

let cached: { token: string; expiresAt: number } | null = null;

export function configuredClientId(): string {
  const v = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  return typeof v === 'string' ? v.trim() : '';
}
function requireClient(): string {
  const id = configuredClientId();
  if (!clientIdValid(id)) throw new DriveError('config', 'Google sign-in is not configured yet. Add your iOS OAuth client ID (see README → Google Drive backup) and rebuild the app.');
  return id;
}

async function post(url: string, body: Record<string, string>): Promise<Record<string, unknown>> {
  let res: Response;
  try { res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: formBody(body) }); }
  catch { throw new DriveError('network', 'Could not reach Google. Check your internet connection.'); }
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new DriveError(json.error === 'invalid_grant' ? 'auth' : 'unknown', json.error === 'invalid_grant' ? 'Your Google sign-in expired. Please sign in again.' : `Google sign-in failed (HTTP ${res.status}).`);
  return json;
}

export async function signIn(): Promise<{ email: string }> {
  const clientId = requireClient();
  const redirectUri = redirectUriFor(clientId);
  const verifier = base64Url(btoa(String.fromCharCode(...Crypto.getRandomBytes(32))));
  const challenge = base64Url(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }));
  const state = base64Url(btoa(String.fromCharCode(...Crypto.getRandomBytes(12))));
  const result = await WebBrowser.openAuthSessionAsync(buildAuthUrl({ clientId, redirectUri, challenge, state }), redirectUri);
  if (result.type !== 'success') throw new DriveError('cancelled', 'Sign-in was cancelled.');
  const parsed = parseAuthRedirect(result.url, state);
  if ('error' in parsed) throw new DriveError(parsed.error.includes('cancelled') ? 'cancelled' : 'auth', parsed.error);
  const tok = await post(TOKEN_ENDPOINT, { client_id: clientId, code: parsed.code, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: redirectUri });
  if (typeof tok.access_token !== 'string' || typeof tok.refresh_token !== 'string') throw new DriveError('auth', 'Google did not return a refresh token. Remove the app from your Google account permissions and sign in again.');
  cached = { token: tok.access_token, expiresAt: Date.now() + (Number(tok.expires_in) || 3600) * 1000 - 60_000 };
  await SecureStore.setItemAsync(REFRESH_KEY, tok.refresh_token);
  let email = '';
  try {
    const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${tok.access_token}` } });
    email = ((await r.json()) as { email?: string }).email ?? '';
  } catch { /* email is cosmetic */ }
  await SecureStore.setItemAsync(EMAIL_KEY, email);
  return { email };
}

export async function signedInEmail(): Promise<string | null> {
  try { return (await SecureStore.getItemAsync(REFRESH_KEY)) ? (await SecureStore.getItemAsync(EMAIL_KEY)) || 'Google account' : null; } catch { return null; }
}
export async function signOut(): Promise<void> {
  const refresh = await SecureStore.getItemAsync(REFRESH_KEY).catch(() => null);
  cached = null;
  await SecureStore.deleteItemAsync(REFRESH_KEY).catch(() => undefined);
  await SecureStore.deleteItemAsync(EMAIL_KEY).catch(() => undefined);
  if (refresh) { try { await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refresh)}`, { method: 'POST' }); } catch { /* best effort */ } }
}

async function accessToken(): Promise<string> {
  if (cached && cached.expiresAt > Date.now()) return cached.token;
  const clientId = requireClient();
  const refresh = await SecureStore.getItemAsync(REFRESH_KEY).catch(() => null);
  if (!refresh) throw new DriveError('auth', 'Not signed in to Google.');
  const tok = await post(TOKEN_ENDPOINT, { client_id: clientId, refresh_token: refresh, grant_type: 'refresh_token' });
  if (typeof tok.access_token !== 'string') throw new DriveError('auth', 'Could not refresh the Google sign-in. Please sign in again.');
  cached = { token: tok.access_token, expiresAt: Date.now() + (Number(tok.expires_in) || 3600) * 1000 - 60_000 };
  return cached.token;
}

async function api(url: string, init: RequestInit = {}): Promise<Response> {
  const token = await accessToken();
  let res: Response;
  try { res = await fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` } }); }
  catch { throw new DriveError('network', 'Could not reach Google Drive. Check your internet connection.'); }
  if (res.ok) return res;
  if (res.status === 401) { cached = null; throw new DriveError('auth', 'Google sign-in expired. Please sign in again.'); }
  if (res.status === 403 || res.status === 429) throw new DriveError('quota', 'Google Drive refused the request (permission, quota or rate limit). Try again later.');
  if (res.status === 404) throw new DriveError('not_found', 'File not found on Google Drive.');
  if (res.status >= 500) throw new DriveError('server', 'Google Drive is temporarily unavailable. Try again.');
  throw new DriveError('unknown', `Google Drive error (HTTP ${res.status}).`);
}

export interface DriveFile { id: string; name: string }
export async function listFiles(): Promise<DriveFile[]> {
  const out: DriveFile[] = [];
  let pageToken = '';
  do {
    const res = await api(`${API}/files?spaces=appDataFolder&pageSize=1000&fields=nextPageToken,files(id,name)${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`);
    const j = (await res.json()) as { files?: DriveFile[]; nextPageToken?: string };
    out.push(...(j.files ?? []));
    pageToken = j.nextPageToken ?? '';
  } while (pageToken);
  return out;
}

async function upload(name: string, mime: string, content: string, isBase64: boolean, existingId?: string): Promise<void> {
  const boundary = `smartbag${Date.now().toString(36)}`;
  const body = buildMultipart(boundary, existingId ? { name } : { name, parents: ['appDataFolder'] }, mime, content, isBase64);
  await api(`${UPLOAD}/files${existingId ? `/${existingId}` : ''}?uploadType=multipart`, {
    method: existingId ? 'PATCH' : 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body,
  });
}

export interface BackupProgress { (done: number, total: number): void }
export async function backupToDrive(json: string, photos: Array<{ name: string; read: () => Promise<string | null> }>, onProgress?: BackupProgress): Promise<{ photosUploaded: number }> {
  const files = await listFiles();
  const byName = new Map(files.map((f) => [f.name, f.id]));
  await upload(BACKUP_FILE, 'application/json', json, false, byName.get(BACKUP_FILE));
  const missing = photos.filter((p) => !byName.has(p.name));
  let done = 0;
  for (const p of missing) {
    const data = await p.read();
    if (data) await upload(p.name, 'image/jpeg', data, true);
    done += 1;
    onProgress?.(done, missing.length);
  }
  return { photosUploaded: done };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onloadend = () => (typeof r.result === 'string' ? resolve(r.result.slice(r.result.indexOf(',') + 1)) : reject(new Error('read failed')));
    r.onerror = () => reject(new Error('read failed'));
    r.readAsDataURL(blob);
  });
}
export async function downloadBackup(): Promise<{ json: string; photoFiles: DriveFile[] } | null> {
  const files = await listFiles();
  const b = files.find((f) => f.name === BACKUP_FILE);
  if (!b) return null;
  const res = await api(`${API}/files/${b.id}?alt=media`);
  return { json: await res.text(), photoFiles: files.filter((f) => f.name !== BACKUP_FILE) };
}
export async function downloadPhotoBase64(id: string): Promise<string> {
  const res = await api(`${API}/files/${id}?alt=media`);
  return blobToBase64(await res.blob());
}
