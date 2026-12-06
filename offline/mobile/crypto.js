import { Buffer } from 'buffer';
import { sha256 } from '@noble/hashes/sha2.js';
import { ed25519 } from '@noble/curves/ed25519.js';
export const randomUUID = () => globalThis.crypto.randomUUID();
export const randomBytes = size => Buffer.from(globalThis.crypto.getRandomValues(new Uint8Array(size)));
export function createHash(algorithm) {
  if (algorithm !== 'sha256') throw new Error('HASH_NOT_SUPPORTED');
  let data;
  return { update(value) { data = Buffer.from(value); return this; }, digest(encoding) { return Buffer.from(sha256(data)).toString(encoding); } };
}
export function verify(_algorithm, data, pem, signature) {
  const der = Buffer.from(pem.replace(/-----[^-]+-----|\s/g, ''), 'base64');
  // Exact Ed25519 SubjectPublicKeyInfo prefix, reject all other algorithms/encodings.
  if (der.length !== 44 || der.subarray(0, 12).toString('hex') !== '302a300506032b6570032100') return false;
  return ed25519.verify(signature, data, der.subarray(12), { zip215: false });
}
