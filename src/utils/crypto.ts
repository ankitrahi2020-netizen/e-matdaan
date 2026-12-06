import type { BallotBlock, ChainVerificationResult } from '../types/voting';

export function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function sha256Hex(message: string): Promise<string> {
  const encoded = new TextEncoder().encode(message);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Exact canonical block hash format shared between SQL (pgcrypto) and browser verifier:
 * lower-hex SHA-256 of UTF-8 string: `${idx}|${tsMs}|${pseudonym}|${ciphertext}|${prevHash}`
 */
export async function computeBlockHash(
  idx: number,
  tsMs: number,
  pseudonym: string,
  ciphertext: string,
  prevHash: string
): Promise<string> {
  return sha256Hex(`${idx}|${tsMs}|${pseudonym}|${ciphertext}|${prevHash}`);
}

export async function generateElectionRsaKeyPair(): Promise<{
  publicKeySpkiBase64: string;
  privateKeyPkcs8Base64: string;
}> {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['encrypt', 'decrypt']
  );
  const spki = await crypto.subtle.exportKey('spki', keyPair.publicKey);
  const pkcs8 = await crypto.subtle.exportKey('pkcs8', keyPair.privateKey);
  return {
    publicKeySpkiBase64: arrayBufferToBase64(spki),
    privateKeyPkcs8Base64: arrayBufferToBase64(pkcs8),
  };
}

export async function encryptBallotWithPublicKey(
  publicKeySpkiBase64: string,
  candidateId: string
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'spki',
    base64ToArrayBuffer(publicKeySpkiBase64),
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt']
  );
  const nonce = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2);
  const plaintext = JSON.stringify({ candidateId, nonce });
  const encrypted = await crypto.subtle.encrypt(
    { name: 'RSA-OAEP' },
    key,
    new TextEncoder().encode(plaintext)
  );
  return arrayBufferToBase64(encrypted);
}

export async function decryptBallotWithPrivateKey(
  privateKeyPkcs8Base64: string,
  ciphertextBase64: string
): Promise<{ candidateId: string; nonce: string }> {
  const key = await crypto.subtle.importKey(
    'pkcs8',
    base64ToArrayBuffer(privateKeyPkcs8Base64),
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['decrypt']
  );
  const decrypted = await crypto.subtle.decrypt(
    { name: 'RSA-OAEP' },
    key,
    base64ToArrayBuffer(ciphertextBase64)
  );
  return JSON.parse(new TextDecoder().decode(decrypted));
}

export async function verifyLedgerChain(
  blocks: BallotBlock[],
  onProgress?: (checked: number, total: number) => void
): Promise<ChainVerificationResult> {
  const sorted = [...blocks].sort((a, b) => a.idx - b.idx);
  const checkedIndices: number[] = [];

  if (sorted.length === 0) {
    return { valid: true, totalBlocks: 0, brokenAtIdx: null, checkedIndices };
  }

  for (let i = 0; i < sorted.length; i++) {
    const b = sorted[i];
    const expectedPrev = i === 0 ? '0'.repeat(64) : sorted[i - 1].hash;
    const expectedHash = await computeBlockHash(b.idx, b.tsMs, b.pseudonym, b.ciphertext, b.prevHash);

    if (b.idx !== i) {
      return {
        valid: false,
        totalBlocks: sorted.length,
        brokenAtIdx: b.idx,
        reason: `Unexpected block index ${b.idx} (expected ${i})`,
        checkedIndices,
      };
    }

    if (b.prevHash !== expectedPrev) {
      return {
        valid: false,
        totalBlocks: sorted.length,
        brokenAtIdx: b.idx,
        reason: `Previous hash link mismatch at block #${b.idx}`,
        checkedIndices,
      };
    }

    if (b.hash !== expectedHash) {
      return {
        valid: false,
        totalBlocks: sorted.length,
        brokenAtIdx: b.idx,
        reason: `Block #${b.idx} hash mismatch — record contents were modified without recomputing chain`,
        checkedIndices,
      };
    }

    checkedIndices.push(b.idx);
    onProgress?.(i + 1, sorted.length);
  }

  return {
    valid: true,
    totalBlocks: sorted.length,
    brokenAtIdx: null,
    checkedIndices,
  };
}

export function maskVoterCode(code: string): string {
  if (code.length < 7) return code;
  return `${code.slice(0, 5)}***${code.slice(-2)}`;
}

export function shortenHex(hex: string, start = 10, end = 6): string {
  if (hex.length <= start + end + 3) return hex;
  return `${hex.slice(0, start)}…${hex.slice(-end)}`;
}
