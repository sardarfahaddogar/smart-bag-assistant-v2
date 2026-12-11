export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
export const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
export const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';

/** base64 -> base64url (RFC 4648 §5), no padding — required for PKCE. */
export const base64Url = (b64: string) => b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function clientIdValid(id: string): boolean {
  return /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/i.test(id.trim());
}
/** iOS OAuth clients redirect to the reversed client id scheme. */
export function redirectUriFor(clientId: string): string {
  return `com.googleusercontent.apps.${clientId.trim().replace(/\.apps\.googleusercontent\.com$/i, '')}:/oauthredirect`;
}
export function reversedScheme(clientId: string): string {
  return redirectUriFor(clientId).split(':/')[0];
}
export function buildAuthUrl(o: { clientId: string; redirectUri: string; challenge: string; state: string }): string {
  const q = new URLSearchParams({
    client_id: o.clientId.trim(), redirect_uri: o.redirectUri, response_type: 'code',
    scope: `openid email ${DRIVE_SCOPE}`, code_challenge: o.challenge, code_challenge_method: 'S256',
    state: o.state, access_type: 'offline', prompt: 'consent',
  });
  return `${AUTH_ENDPOINT}?${q.toString()}`;
}
export function parseAuthRedirect(url: string, expectedState: string): { code: string } | { error: string } {
  const qs = url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0] : '';
  const p = new URLSearchParams(qs);
  if (p.get('error')) return { error: p.get('error') === 'access_denied' ? 'Sign-in was cancelled.' : 'Google returned an error during sign-in.' };
  if (p.get('state') !== expectedState) return { error: 'Sign-in response did not match the request. Please try again.' };
  const code = p.get('code');
  return code ? { code } : { error: 'Google did not return a sign-in code.' };
}
export function formBody(o: Record<string, string>): string {
  return Object.entries(o).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
}
/** multipart/related upload body: JSON metadata + base64 or text payload. */
export function buildMultipart(boundary: string, metadata: object, mimeType: string, content: string, isBase64: boolean): string {
  return [
    `--${boundary}`, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify(metadata),
    `--${boundary}`, `Content-Type: ${mimeType}`, ...(isBase64 ? ['Content-Transfer-Encoding: base64'] : []), '', content,
    `--${boundary}--`, '',
  ].join('\r\n');
}
export const photoFileName = (id: string) => `photo_${id}.jpg`;
export function photoIdFromFileName(name: string): string | null {
  const m = /^photo_([A-Za-z0-9_-]+)\.jpg$/.exec(name);
  return m ? m[1] : null;
}
export const BACKUP_FILE = 'backup.json';
