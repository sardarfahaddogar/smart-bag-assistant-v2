export type ImageMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/heic';

export interface PreparedImage {
  mimeType: ImageMime;
  data: string; // pure base64, no data: prefix
}

export class ImageError extends Error {
  code: 'empty' | 'invalid' | 'unsupported' | 'too_large';
  constructor(code: ImageError['code'], message: string) {
    super(message);
    this.name = 'ImageError';
    this.code = code;
  }
}

/** ~10 MB of image data. Gemini's inline request limit is 20 MB in total. */
export const MAX_BASE64_CHARS = 14_000_000;

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function decodeHead(b64: string, nBytes: number): number[] {
  const out: number[] = [];
  const chars = b64.slice(0, Math.ceil((nBytes * 4) / 3) + 4);
  let buf = 0;
  let bits = 0;
  for (const ch of chars) {
    const v = B64.indexOf(ch);
    if (v < 0) break;
    buf = (buf << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buf >> bits) & 0xff);
      buf &= (1 << bits) - 1;
      if (out.length >= nBytes) break;
    }
  }
  return out;
}

function sniff(bytes: number[]): ImageMime | null {
  const ascii = (a: number, b: number) => String.fromCharCode(...bytes.slice(a, b));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image/png';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (ascii(4, 8) === 'ftyp' && /^(heic|heix|hevc|mif1|msf1|heim|heis)/.test(ascii(8, 12))) return 'image/heic';
  return null;
}

/**
 * Accepts a raw base64 string OR a full data URI. Strips the prefix, removes whitespace, validates the
 * alphabet and detects the real MIME type from the file signature (more reliable than the picker's hint).
 */
export function prepareBase64Image(input: string, hintedMime?: string | null): PreparedImage {
  if (typeof input !== 'string' || !input.trim()) throw new ImageError('empty', 'The image is empty.');
  let data = input.trim();
  let prefixMime: string | null = null;
  const m = /^data:([^;,]+)?(?:;[^,]*)?,/i.exec(data);
  if (m) {
    prefixMime = m[1] ? m[1].toLowerCase() : null;
    data = data.slice(m[0].length);
  }
  data = data.replace(/\s+/g, '');
  if (!data) throw new ImageError('empty', 'The image is empty.');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data.slice(0, 4096)) || !/^[A-Za-z0-9+/=]+$/.test(data.slice(-256))) {
    throw new ImageError('invalid', 'The image data could not be read.');
  }
  if (data.length > MAX_BASE64_CHARS) {
    throw new ImageError('too_large', 'That image is too large. Use a smaller photo or take a new one.');
  }
  const detected = sniff(decodeHead(data, 16));
  if (detected) return { mimeType: detected, data };
  const hint = (hintedMime || prefixMime || '').toLowerCase();
  if (hint === 'image/jpg') return { mimeType: 'image/jpeg', data };
  if (hint === 'image/jpeg' || hint === 'image/png' || hint === 'image/webp') return { mimeType: hint, data };
  throw new ImageError('unsupported', 'Unsupported image format. Use a JPEG or PNG picture.');
}
