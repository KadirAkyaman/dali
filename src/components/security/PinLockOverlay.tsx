import React, { useState } from 'react';
import { Lock, Unlock } from 'lucide-react';
import { verifyPin } from '../../services/cryptoBackupService';
import { Button } from '../ui/Button';
import styles from './PinLockOverlay.module.css';

interface PinLockOverlayProps {
  pinHash: string;
  onUnlock: () => void;
}

export const PinLockOverlay: React.FC<PinLockOverlayProps> = ({ pinHash, onUnlock }) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim()) {
      setError('Lütfen PIN kodunuzu girin.');
      return;
    }

    setChecking(true);
    setError('');
    try {
      const ok = await verifyPin(pin.trim(), pinHash);
      if (ok) {
        setPin('');
        onUnlock();
      } else {
        setError('PIN kodu hatalı. Tekrar deneyin.');
        setPin('');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Dali PIN Kilidi">
      <div className={styles.card}>
        <div className={styles.iconWrap}>
          <Lock size={22} />
        </div>
        <div>
          <h2 className={styles.title}>Çalışma Alanı Kilitli</h2>
          <p className={styles.subtitle}>
            Devam etmek için 4–6 haneli Dali PIN kodunuzu girin.
          </p>
        </div>

        <form className={styles.form} onSubmit={handleSubmit}>
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            autoFocus
            value={pin}
            onChange={(e) => {
              setPin(e.target.value.replace(/\D/g, ''));
              if (error) setError('');
            }}
            placeholder="••••"
            aria-label="PIN Kodu"
            className={styles.pinInput}
          />
          {error && <div className={styles.error}>{error}</div>}
          <Button type="submit" variant="primary" size="lg" disabled={checking} icon={<Unlock size={15} />}>
            {checking ? 'Doğrulanıyor...' : 'Kilidi Aç'}
          </Button>
        </form>
      </div>
    </div>
  );
};
