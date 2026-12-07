// HomeyScript har ingen crypto.getRandomValues. Vi laver en SHA-256-baseret generator,
// der blandes med Math.random, tid og fetch-svartider (indsamlet løbende via addEntropy).
import { sha256 } from '@noble/hashes/sha2.js';
let pool = new Uint8Array(32);
let counter = 0;
function mix(extra: string) {
  const enc = new TextEncoderLite().encode(extra);
  const buf = new Uint8Array(pool.length + enc.length);
  buf.set(pool); buf.set(enc, pool.length);
  pool = sha256(buf);
}
class TextEncoderLite { encode(s: string) { const a = new Uint8Array(s.length * 2); for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a[2 * i] = c & 255; a[2 * i + 1] = c >> 8; } return a; } }
export function addEntropy(x: unknown) { mix(String(x) + '|' + Date.now() + '|' + Math.random()); }
for (let i = 0; i < 64; i++) mix(`${Math.random()}|${Date.now()}|${i}`);
export function randomBytes(n: number): Uint8Array {
  mix(`${Math.random()}|${Math.random()}|${Date.now()}`);
  const out = new Uint8Array(n);
  let off = 0;
  while (off < n) {
    const blk = sha256(new Uint8Array([...pool, ...String(++counter).split('').map((c) => c.charCodeAt(0))]));
    out.set(blk.subarray(0, Math.min(32, n - off)), off); off += 32;
  }
  mix('after' + counter);
  return out;
}
