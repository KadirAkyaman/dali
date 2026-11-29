import React, { useState } from 'react';
import { Download, Loader2, RefreshCw, Sparkles, X } from 'lucide-react';
import { UpdaterService } from '../../services/updaterService';
import { Button } from './Button';
import styles from './UpdatePromptModal.module.css';

interface UpdatePromptModalProps {
  isOpen: boolean;
  version: string;
  notes?: string;
  onClose: () => void;
}

export const UpdatePromptModal: React.FC<UpdatePromptModalProps> = ({
  isOpen,
  version,
  notes,
  onClose,
}) => {
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleInstall = async () => {
    setInstalling(true);
    setError(null);
    setProgress(0);
    const res = await UpdaterService.downloadAndInstall((pct) => {
      setProgress(pct);
    });
    if (!res.success) {
      setInstalling(false);
      setError(res.error || 'Güncelleme indirilemedi veya kurulamadı.');
    }
  };

  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-labelledby="update-modal-title">
      <div className={styles.modal}>
        <div className={styles.header}>
          <div className={styles.iconWrap}>
            <Sparkles size={18} />
          </div>
          <div className={styles.titleBlock}>
            <h2 id="update-modal-title" className={styles.title}>
              Yeni Sürüm Hazır: v{version}
            </h2>
            <p className={styles.subtitle}>
              Dali için yeni bir güncelleme yayınlandı. Şimdi indirip kurmak ister misin?
            </p>
          </div>
          {!installing && (
            <button
              type="button"
              className={styles.closeBtn}
              onClick={onClose}
              aria-label="Kapat"
            >
              <X size={15} />
            </button>
          )}
        </div>

        {notes && (
          <div className={styles.notesBox}>
            <div className={styles.notesLabel}>Sürüm Notları</div>
            <div className={styles.notesBody}>{notes}</div>
          </div>
        )}

        {installing && (
          <div className={styles.progressWrap}>
            <div className={styles.progressHeader}>
              <span>Güncelleme indiriliyor ve kuruluyor...</span>
              <span>%{progress}</span>
            </div>
            <div className={styles.progressTrack}>
              <div
                className={styles.progressFill}
                style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
              />
            </div>
          </div>
        )}

        {error && <div className={styles.errorBox}>{error}</div>}

        <div className={styles.actions}>
          {!installing && (
            <Button variant="secondary" size="sm" onClick={onClose}>
              Sonra Hatırlat
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            onClick={handleInstall}
            disabled={installing}
            icon={
              installing ? (
                <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
              ) : error ? (
                <RefreshCw size={14} />
              ) : (
                <Download size={14} />
              )
            }
          >
            {installing
              ? `Yükleniyor (%${progress})...`
              : error
                ? 'Tekrar Dene'
                : 'Şimdi Güncelle'}
          </Button>
        </div>
      </div>
    </div>
  );
};
