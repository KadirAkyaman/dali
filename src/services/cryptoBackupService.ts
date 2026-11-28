export interface EncryptedBackupEnvelope {
  format: 'dali-encrypted-backup';
  version: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  cipher: 'AES-256-GCM';
  salt: string;
  iv: string;
  ciphertext: string;
  created_at: string;
}

const PBKDF2_ITERATIONS = 100_000;

function getSubtleCrypto(): SubtleCrypto {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || !cryptoObj.subtle) {
    throw new Error('Bu ortamda WebCrypto desteği bulunamadı.');
  }
  return cryptoObj.subtle;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function deriveAesKey(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const enc = new TextEncoder();
  const baseKey = await subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt.buffer.slice(salt.byteOffset, salt.byteOffset + salt.byteLength) as ArrayBuffer,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function isEncryptedBackup(content: string): boolean {
  try {
    const parsed: unknown = JSON.parse(content);
    return (
      typeof parsed === 'object' &&
      parsed !== null &&
      (parsed as Partial<EncryptedBackupEnvelope>).format === 'dali-encrypted-backup' &&
      (parsed as Partial<EncryptedBackupEnvelope>).version === 1
    );
  } catch {
    return false;
  }
}

export async function encryptBackup(plaintextJson: string, password: string): Promise<string> {
  if (!password || password.length < 4) {
    throw new Error('Şifreli yedek için en az 4 karakterli bir parola girmelisiniz.');
  }

  const subtle = getSubtleCrypto();
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(password, salt, PBKDF2_ITERATIONS);

  const encoded = new TextEncoder().encode(plaintextJson);
  const cipherBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded
  );

  const envelope: EncryptedBackupEnvelope = {
    format: 'dali-encrypted-backup',
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    cipher: 'AES-256-GCM',
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
    created_at: new Date().toISOString(),
  };

  return JSON.stringify(envelope, null, 2);
}

export async function decryptBackup(encryptedContent: string, password: string): Promise<string> {
  if (!password) {
    throw new Error('Yedek şifresi boş olamaz.');
  }

  let parsed: EncryptedBackupEnvelope;
  try {
    parsed = JSON.parse(encryptedContent) as EncryptedBackupEnvelope;
  } catch {
    throw new Error('Geçersiz şifreli yedek biçimi.');
  }

  if (parsed.format !== 'dali-encrypted-backup' || parsed.version !== 1) {
    throw new Error('Desteklenmeyen şifreli yedek sürümü.');
  }

  const subtle = getSubtleCrypto();
  const salt = base64ToBytes(parsed.salt);
  const iv = base64ToBytes(parsed.iv);
  const ciphertext = base64ToBytes(parsed.ciphertext);

  const key = await deriveAesKey(password, salt, parsed.iterations || PBKDF2_ITERATIONS);

  try {
    const decryptedBuffer = await subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: iv.buffer.slice(iv.byteOffset, iv.byteOffset + iv.byteLength) as ArrayBuffer,
      },
      key,
      ciphertext.buffer.slice(ciphertext.byteOffset, ciphertext.byteOffset + ciphertext.byteLength) as ArrayBuffer
    );
    return new TextDecoder().decode(decryptedBuffer);
  } catch {
    throw new Error('Hatalı parola veya bozuk şifreli yedek dosyası.');
  }
}

export async function hashPin(pin: string): Promise<string> {
  const subtle = getSubtleCrypto();
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const saltHex = bytesToHex(salt);
  const enc = new TextEncoder();
  const baseKey = await subtle.importKey('raw', enc.encode(pin), { name: 'PBKDF2' }, false, [
    'deriveBits',
  ]);
  const derivedBits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  return `pbkdf2:${saltHex}:${bytesToHex(new Uint8Array(derivedBits))}`;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : '';
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export async function verifyPin(pin: string, storedHash: string): Promise<boolean> {
  const subtle = getSubtleCrypto();
  const parts = storedHash.split(':');
  let actualHex = '';
  let expectedHex = '';

  if (parts.length === 3 && parts[0] === 'pbkdf2') {
    const [, saltHex, expHex] = parts;
    if (!saltHex || !expHex) return false;
    expectedHex = expHex;
    const salt = hexToBytes(saltHex);
    const enc = new TextEncoder();
    const baseKey = await subtle.importKey('raw', enc.encode(pin), { name: 'PBKDF2' }, false, [
      'deriveBits',
    ]);
    const derivedBits = await subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: salt as BufferSource,
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256',
      },
      baseKey,
      256
    );
    actualHex = bytesToHex(new Uint8Array(derivedBits));
  } else if (parts.length === 2) {
    const [saltHex, expHex] = parts;
    if (!saltHex || !expHex) return false;
    expectedHex = expHex;
    const digest = await subtle.digest(
      'SHA-256',
      new TextEncoder().encode(`${saltHex}:${pin}`)
    );
    actualHex = bytesToHex(new Uint8Array(digest));
  } else {
    return false;
  }

  if (actualHex.length !== expectedHex.length) return false;
  let diff = 0;
  for (let i = 0; i < actualHex.length; i += 1) {
    diff |= actualHex.charCodeAt(i) ^ expectedHex.charCodeAt(i);
  }
  return diff === 0;
}
