import React, { useState } from 'react';
import { Minus, Square, X, Copy, Search, Zap } from 'lucide-react';
import styles from './Titlebar.module.css';

interface TitlebarProps {
  immersive?: boolean;
  onOpenCommandPalette?: () => void;
  onOpenQuickCapture?: () => void;
  focusBadge?: React.ReactNode;
}

export const Titlebar: React.FC<TitlebarProps> = ({
  immersive = false,
  onOpenCommandPalette,
  onOpenQuickCapture,
  focusBadge,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);

  const invokeTauri = async (command: string) => {
    try {
      if (typeof window !== 'undefined') {
        const tauriInternals = (window as any).__TAURI_INTERNALS__;
        if (tauriInternals && typeof tauriInternals.invoke === 'function') {
          return await tauriInternals.invoke(command);
        }
        const tauriCore = (window as any).__TAURI__?.core;
        if (tauriCore && typeof tauriCore.invoke === 'function') {
          return await tauriCore.invoke(command);
        }
      }
    } catch {
      // Web / test fallback
    }
    return null;
  };

  const handleMinimize = async () => {
    await invokeTauri('minimize_window');
  };

  const handleToggleMaximize = async () => {
    const res = await invokeTauri('toggle_maximize');
    if (typeof res === 'boolean') {
      setIsMaximized(res);
    } else {
      setIsMaximized(!isMaximized);
    }
  };

  const handleClose = async () => {
    await invokeTauri('close_window');
  };

  return (
    <header className={`${styles.titlebar} ${immersive ? styles.immersive : ''}`} data-tauri-drag-region>
      <div className={styles.leftGroup}>
        <div className={styles.brandMark} aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="3" width="8" height="8" rx="2.5" fill="currentColor" opacity="0.95" />
            <rect x="13" y="3" width="8" height="8" rx="4" fill="currentColor" opacity="0.45" />
            <rect x="3" y="13" width="8" height="8" rx="4" fill="currentColor" opacity="0.45" />
            <rect x="13" y="13" width="8" height="8" rx="2.5" fill="currentColor" opacity="0.95" />
          </svg>
        </div>
        <span className={styles.title}>Dali</span>
      </div>

      <div className={styles.centerGroup} data-tauri-drag-region>
        {onOpenCommandPalette && (
          <button
            type="button"
            className={styles.commandTrigger}
            onClick={onOpenCommandPalette}
            title="Komut paleti ve hızlı arama (Ctrl + K)"
            aria-label="Komut paletini aç"
          >
            <Search size={12} />
            <span>Ara veya komut çalıştır…</span>
            <kbd className={styles.kbd}>Ctrl K</kbd>
          </button>
        )}
      </div>

      <div className={styles.rightCluster}>
        {focusBadge}

        {onOpenQuickCapture && (
          <button
            type="button"
            className={styles.quickBtn}
            onClick={onOpenQuickCapture}
            title="Hızlı görev veya not yakala (Ctrl + Space)"
            aria-label="Hızlı yakalama"
          >
            <Zap size={12} />
            <span>Hızlı Ekle</span>
          </button>
        )}

        <div className={styles.controls}>
          <button
            type="button"
            className={styles.controlButton}
            onClick={handleMinimize}
            aria-label="Küçült"
            title="Simge durumuna küçült"
          >
            <Minus size={13} />
          </button>
          <button
            type="button"
            className={styles.controlButton}
            onClick={handleToggleMaximize}
            aria-label="Ekranı kapla"
            title={isMaximized ? 'Geri yükle' : 'Ekranı kapla'}
          >
            {isMaximized ? <Copy size={11} /> : <Square size={11} />}
          </button>
          <button
            type="button"
            className={`${styles.controlButton} ${styles.closeButton}`}
            onClick={handleClose}
            aria-label="Kapat"
            title="Kapat (Sistem tepsisine küçültür)"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </header>
  );
};
