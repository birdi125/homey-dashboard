// Erstatning for aula-auth/src/crypto.ts: ren JavaScript (noble), da HomeyScript ikke har node:crypto.
import { Buffer } from 'node:buffer';
import { sha256 as nSha256 } from '@noble/hashes/sha2.js';
import { hmac } from '@noble/hashes/hmac.js';
import { pbkdf2 } from '@noble/hashes/pbkdf2.js';
import { gcm } from '@noble/ciphers/aes.js';
import { randomBytes as rnd } from './random.ts';

const u8 = (x: Buffer | string | Uint8Array) =>
  typeof x === 'string' ? new Uint8Array(Buffer.from(x, 'utf8')) : new Uint8Array(x);
const B = (x: Uint8Array) => Buffer.from(x);
const b64u = (b: Uint8Array) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function randomBytes(n: number): Buffer { return B(rnd(n)); }
export function randomBase64Url(n: number): string { return b64u(rnd(n)); }
export function sha256(input: Buffer | string): Buffer { return B(nSha256(u8(input))); }
export function hmacSha256(key: Buffer | string, data: Buffer | string): Buffer { return B(hmac(nSha256, u8(key), u8(data))); }
export function pbkdf2Sha256(p: Buffer | string, s: Buffer | string, c: number, dkLen: number): Buffer {
  return B(pbkdf2(nSha256, u8(p), u8(s), { c, dkLen }));
}
export interface AesGcmCiphertext { ciphertext: Buffer; tag: Buffer }
export function aesGcmEncrypt(key: Buffer, iv: Buffer, plaintext: Buffer, aad?: Buffer): AesGcmCiphertext {
  const out = gcm(u8(key), u8(iv), aad ? u8(aad) : undefined).encrypt(u8(plaintext));
  return { ciphertext: B(out.subarray(0, out.length - 16)), tag: B(out.subarray(out.length - 16)) };
}
export function aesGcmDecrypt(key: Buffer, iv: Buffer, ciphertext: Buffer, tag: Buffer, aad?: Buffer): Buffer {
  const joined = new Uint8Array(ciphertext.length + tag.length);
  joined.set(u8(ciphertext)); joined.set(u8(tag), ciphertext.length);
  return B(gcm(u8(key), u8(iv), aad ? u8(aad) : undefined).decrypt(joined));
}
