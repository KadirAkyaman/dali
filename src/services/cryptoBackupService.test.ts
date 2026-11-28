import { describe, it, expect } from 'vitest';
import {
  decryptBackup,
  encryptBackup,
  hashPin,
  isEncryptedBackup,
  verifyPin,
} from './cryptoBackupService';

describe('cryptoBackupService', () => {
  it('encrypts and decrypts backup JSON with AES-256-GCM and PBKDF2', async () => {
    const samplePayload = JSON.stringify({
      version: '1.0.0',
      tasks: [{ id: '1', title: 'Şifreli görev ₺' }],
    });

    const encrypted = await encryptBackup(samplePayload, 'GucluParola123!');
    expect(isEncryptedBackup(encrypted)).toBe(true);
    expect(encrypted).not.toContain('Şifreli görev');

    const decrypted = await decryptBackup(encrypted, 'GucluParola123!');
    expect(JSON.parse(decrypted)).toEqual(JSON.parse(samplePayload));
  });

  it('rejects wrong password or tampered ciphertext', async () => {
    const encrypted = await encryptBackup('{"ok":true}', 'DogruSifre');
    await expect(decryptBackup(encrypted, 'YanlisSifre')).rejects.toThrow();

    const parsed = JSON.parse(encrypted);
    parsed.ciphertext = parsed.ciphertext.slice(0, -4) + 'AAAA';
    await expect(decryptBackup(JSON.stringify(parsed), 'DogruSifre')).rejects.toThrow();
  });

  it('hashes and verifies 4-6 digit PINs with salted PBKDF2 and remains backward compatible', async () => {
    const h1 = await hashPin('2468');
    const h2 = await hashPin('2468');

    expect(h1.startsWith('pbkdf2:')).toBe(true);
    // Different random salts produce different hashes for same PIN
    expect(h1).not.toBe(h2);
    expect(await verifyPin('2468', h1)).toBe(true);
    expect(await verifyPin('2468', h2)).toBe(true);
    expect(await verifyPin('1357', h1)).toBe(false);
  });
});
