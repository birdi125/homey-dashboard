// Globale navne som HomeyScript mangler. esbuild "inject" erstatter frie referencer med disse.
import URLPoly from 'core-js-pure/stable/url/index.js';
import USPPoly from 'core-js-pure/stable/url-search-params/index.js';
declare const __env: any;
export const URL: typeof globalThis.URL = URLPoly as any;
export const URLSearchParams: typeof globalThis.URLSearchParams = USPPoly as any;
export function setTimeout(fn: () => void, ms?: number) { __env.wait(ms || 0).then(fn); return 0 as any; }
export function clearTimeout() {}
export class TextEncoder { encode(s: string) { return new Uint8Array(__env.Buffer.from(String(s), 'utf8')); } }
export class TextDecoder { decode(b?: Uint8Array) { return b ? __env.Buffer.from(b).toString('utf8') : ''; } }
export async function fetch(url: string, init: any = {}) {
  const headers: Record<string, string> = { ...(init.headers || {}) };
  if (headers['accept-encoding']) headers['accept-encoding'] = 'gzip, deflate';
  let body = init.body;
  if (body != null && typeof body !== 'string' && !(body instanceof Uint8Array)) body = String(body);
  if (body instanceof Uint8Array) body = __env.Buffer.from(body);
  const res = await __env.fetch(String(url), { method: init.method || 'GET', headers, body, redirect: 'manual' });
  const raw = res.headers.raw ? res.headers.raw() : {};
  __env.entropy(`${url}|${res.status}|${Date.now()}|${res.headers.get('date')}`);
  return {
    status: res.status,
    url: String(url),
    headers: {
      get: (k: string) => res.headers.get(k),
      getSetCookie: () => raw['set-cookie'] || [],
      has: (k: string) => res.headers.has(k),
      forEach: (cb: any) => res.headers.forEach(cb),
      entries: () => Object.entries(raw).map(([k, v]: any) => [k, v.join(', ')])[Symbol.iterator](),
      [Symbol.iterator]() { return this.entries(); },
    },
    text: () => res.text(),
  };
}
