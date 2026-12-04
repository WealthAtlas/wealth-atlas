// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { decryptJson, encryptJson } from './crypto';

const rows = { rows: Array.from({ length: 500 }, (_, i) => ({ id: i, category: 'Groceries' })) };

describe('snapshot encryption', () => {
  it('compresses before encrypting and reads back what it wrote', async () => {
    const { payload, meta } = await encryptJson(rows, 'pass', 19, 1000);
    expect(meta.compression).toBe('gzip');
    expect(payload.length).toBeLessThan(JSON.stringify(rows).length / 3);
    expect(await decryptJson(payload, meta, 'pass')).toEqual(rows);
  });

  // The copy already in the cloud was written without compression.
  it('still reads a blob written before compression', async () => {
    const salt = new Uint8Array(16);
    const iv = new Uint8Array(12);
    const base = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode('pass'),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 1000, hash: 'SHA-256' },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt']
    );
    const cipher = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode(JSON.stringify(rows))
    );
    const b64 = (bytes: ArrayBuffer | Uint8Array) =>
      Buffer.from(bytes as ArrayBuffer).toString('base64');
    const meta = {
      enc: 'AES-GCM',
      kdf: 'PBKDF2-SHA256',
      iterations: 1000,
      salt: b64(salt),
      iv: b64(iv),
      schemaVersion: 18,
    } as const;
    expect(await decryptJson(b64(cipher), meta, 'pass')).toEqual(rows);
  });
});
