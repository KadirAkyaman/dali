import React, { useState, useEffect } from 'react';
import {
  Maximize2,
  Minimize2,
  Plus,
  Check,
  X,
  Pin,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import * as Popover from '@radix-ui/react-popover';
import { listen } from '@tauri-apps/api/event';
import { isTauri } from '@tauri-apps/api/core';
import { useTasks } from '../../app/providers/TaskProvider';
import { useFocus } from '../../app/providers/FocusProvider';
import { formatDisplayDate } from '../../domain/date/dateService';
import { QuoteService, Quote } from '../../domain/quote/quoteService';
import { DynamicIcon } from '../../components/ui/DynamicIcon';
import styles from './CompanionWidget.module.css';

interface CompanionWidgetProps {
  onExpandToFull: () => void;
}

const WIDGET_SIZES = [
  { id: 'small', label: 'Küçük', width: 300, height: 420 },
  { id: 'medium', label: 'Orta', width: 340, height: 500 },
  { id: 'large', label: 'Geniş', width: 420, height: 620 },
];

const OPACITY_OPTIONS = [50, 70, 85, 95, 100];

export const CompanionWidget: React.FC<CompanionWidgetProps> = ({ onExpandToFull }) => {
  const {
    todayStr,
    selectedDate,
    setSelectedDate,
    tasks,
    settings,
    updateSettings,
    toggleTask,
    addTask,
    refreshTasks,
  } = useTasks();
  const focus = useFocus();
  const [remoteFocus, setRemoteFocus] = useState<{
    isRunning: boolean;
    timeLeft: number;
    mode: string;
    durationMinutes?: number;
  } | null>(null);

  useEffect(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;
    listen<{ isRunning: boolean; timeLeft: number; mode: string; durationMinutes?: number }>(
      'dali://focus-tick',
      (event) => {
        setRemoteFocus(event.payload);
      }
    ).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const remoteDefaultSecs = (remoteFocus?.durationMinutes || 25) * 60;
  const remoteIsActive =
    Boolean(remoteFocus) &&
    (Boolean(remoteFocus?.isRunning) ||
      (remoteFocus!.timeLeft > 0 && remoteFocus!.timeLeft < remoteDefaultSecs));

  const effectiveFocus = remoteIsActive
    ? remoteFocus
    : focus.isRunning || (focus.timeLeft > 0 && focus.timeLeft < focus.totalSeconds)
      ? { isRunning: focus.isRunning, timeLeft: focus.timeLeft, mode: focus.mode }
      : null;

  const formattedFocusClock = effectiveFocus
    ? `${String(Math.floor(effectiveFocus.timeLeft / 60)).padStart(2, '0')}:${String(
        effectiveFocus.timeLeft % 60
      ).padStart(2, '0')}`
    : null;

  useEffect(() => {
    void refreshTasks();
    // Only refresh once on widget mount; live cross-window sync handles subsequent updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedDate !== todayStr) {
      setSelectedDate(todayStr);
    }
  }, [todayStr, selectedDate, setSelectedDate]);

  useEffect(() => {
    if (settings.widget_opacity) {
      setOpacity(settings.widget_opacity);
    }
    if (settings.widget_always_on_top !== undefined) {
      setIsPinned(settings.widget_always_on_top);
      invokeTauri('set_always_on_top', { alwaysOnTop: settings.widget_always_on_top });
    }
    if (settings.widget_size) {
      const mappedSize =
        settings.widget_size === 'compact'
          ? 'small'
          : settings.widget_size === 'large'
            ? 'large'
            : 'medium';
      setActiveSize(mappedSize);
    }
  }, [settings.widget_opacity, settings.widget_always_on_top, settings.widget_size]);

  const [newTitle, setNewTitle] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [quote, setQuote] = useState<Quote>(() => QuoteService.getDailyQuote(todayStr));

  const [isMiniBar, setIsMiniBar] = useState<boolean>(() => {
    return localStorage.getItem('dali_widget_is_mini') === 'true';
  });

  const [miniTaskIndex, setMiniTaskIndex] = useState(0);

  const [isPinned, setIsPinned] = useState<boolean>(() => {
    return localStorage.getItem('dali_widget_pinned') === 'true';
  });

  const [opacity, setOpacity] = useState<number>(() => {
    const saved = localStorage.getItem('dali_widget_opacity');
    return saved ? parseInt(saved, 10) : 100;
  });

  const [showQuote, setShowQuote] = useState<boolean>(() => {
    return localStorage.getItem('dali_widget_show_quote') !== 'false';
  });

  const [activeSize, setActiveSize] = useState<string>('medium');

  const todayTasks = tasks.filter((t) => {
    if (t.scheduled_date !== todayStr) return false;
    if (!settings.widget_show_routines && t.recurrence_rule_id) return false;
    if (settings.widget_only_pending && t.status === 'completed') return false;
    return true;
  });
  const allTodayTasks = tasks.filter((t) => t.scheduled_date === todayStr);
  const completedCount = allTodayTasks.filter((t) => t.status === 'completed').length;
  const totalCount = allTodayTasks.length;
  const progressPercent = totalCount > 0 ? (completedCount / totalCount) * 100 : 0;

  // Active uncompleted tasks for mini mode
  const pendingTasks = allTodayTasks.filter((t) => t.status !== 'completed');

  const invokeTauri = async (command: string, args?: Record<string, any>) => {
    try {
      if (typeof window !== 'undefined') {
        const tauriInternals = (window as any).__TAURI_INTERNALS__;
        if (tauriInternals && typeof tauriInternals.invoke === 'function') {
          return await tauriInternals.invoke(command, args);
        }
        const tauriCore = (window as any).__TAURI__?.core;
        if (tauriCore && typeof tauriCore.invoke === 'function') {
          return await tauriCore.invoke(command, args);
        }
      }
    } catch (err) {
      console.warn('Tauri komutu çalıştırılamadı:', command, err);
    }
    return null;
  };

  const handleTogglePin = async () => {
    const nextPinned = !isPinned;
    setIsPinned(nextPinned);
    localStorage.setItem('dali_widget_pinned', String(nextPinned));
    await updateSettings({ widget_always_on_top: nextPinned });
    await invokeTauri('set_always_on_top', { alwaysOnTop: nextPinned });
  };

  const handleToggleMiniBar = async () => {
    const nextState = !isMiniBar;
    setIsMiniBar(nextState);
    localStorage.setItem('dali_widget_is_mini', String(nextState));

    if (nextState) {
      // Switch to ultra mini bar (280x115)
      await invokeTauri('set_widget_size', { width: 280, height: 115 });
    } else {
      // Restore standard widget size
      const currentSizeObj = WIDGET_SIZES.find((s) => s.id === activeSize) || WIDGET_SIZES[1];
      await invokeTauri('set_widget_size', {
        width: currentSizeObj.width,
        height: currentSizeObj.height,
      });
    }
  };

  const handleSetSize = async (sizeId: string) => {
    const size = WIDGET_SIZES.find((s) => s.id === sizeId);
    if (!size) return;
    setActiveSize(sizeId);
    const mappedSetting =
      sizeId === 'small' ? 'compact' : sizeId === 'large' ? 'large' : 'standard';
    await updateSettings({ widget_size: mappedSetting });
    if (isMiniBar) {
      setIsMiniBar(false);
      localStorage.setItem('dali_widget_is_mini', 'false');
    }
    await invokeTauri('set_widget_size', { width: size.width, height: size.height });
  };

  const handleSetOpacity = async (val: number) => {
    setOpacity(val);
    localStorage.setItem('dali_widget_opacity', String(val));
    await updateSettings({ widget_opacity: val });
  };

  const handleToggleShowQuote = () => {
    const nextVal = !showQuote;
    setShowQuote(nextVal);
    localStorage.setItem('dali_widget_show_quote', String(nextVal));
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    await addTask({ title: trimmed });
    setNewTitle('');
    setIsAdding(false);
  };

  const handleClose = async () => {
    await invokeTauri('close_window');
  };

  const widgetBg = `color-mix(in srgb, var(--surface) ${opacity}%, transparent)`;

  // ==========================================
  // ULTRA-MINI BAR MODU RENDER
  // ==========================================
  if (isMiniBar) {
    const currentMiniTask = pendingTasks[miniTaskIndex % (pendingTasks.length || 1)] || null;

    return (
      <div
        className={styles.miniBarContainer}
        style={{
          backgroundColor: widgetBg,
        }}
      >
        <div className={styles.miniBarHeader} data-tauri-drag-region>
          <div className={styles.brandGroup}>
            <span className={styles.brandMark} aria-hidden="true">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none">
                <rect x="3" y="3" width="8" height="8" rx="2.5" fill="currentColor" opacity="0.95" />
                <rect x="13" y="3" width="8" height="8" rx="4" fill="currentColor" opacity="0.45" />
                <rect x="3" y="13" width="8" height="8" rx="4" fill="currentColor" opacity="0.45" />
                <rect x="13" y="13" width="8" height="8" rx="2.5" fill="currentColor" opacity="0.95" />
              </svg>
            </span>
            <span className={styles.brandText}>Dali</span>
            <span className={styles.miniProgressBadge}>
              %{Math.round(progressPercent)}
            </span>
          </div>

          <div className={styles.headerControls}>
            {/* Always on top / Pin */}
            <button
              type="button"
              className={`${styles.controlButton} ${isPinned ? styles.controlButtonActive : ''}`}
              onClick={handleTogglePin}
              title={isPinned ? 'Sabitlemeyi kaldır' : 'Her zaman üstte tut'}
              aria-label="Her zaman üstte tut"
            >
              <Pin size={11} style={{ transform: isPinned ? 'rotate(45deg)' : 'none' }} />
            </button>

            {/* Genişlet (Normal widgete dön) */}
            <button
              type="button"
              className={styles.controlButton}
              onClick={handleToggleMiniBar}
              title="Normal Widget Görünümüne Genişlet"
              aria-label="Normal Widget Görünümüne Genişlet"
            >
              <Maximize2 size={11} />
            </button>

            {/* Kapat */}
            <button
              type="button"
              className={`${styles.controlButton} ${styles.closeButton}`}
              onClick={handleClose}
              title="Kapat"
              aria-label="Kapat"
            >
              <X size={12} />
            </button>
          </div>
        </div>

        <div className={styles.miniBarContent}>
          {currentMiniTask ? (
            <>
              <div className={styles.miniBarTaskMain}>
                <button
                  type="button"
                  className={styles.miniBarCheck}
                  onClick={() => toggleTask(currentMiniTask.id)}
                  title="Tamamla"
                  aria-label="Tamamla"
                >
                  {currentMiniTask.status === 'completed' && <Check size={10} strokeWidth={2.5} />}
                </button>
                {currentMiniTask.priority && (
                  <span
                    className={`${styles.widgetPriority} ${styles[`priority${currentMiniTask.priority[0].toUpperCase()}${currentMiniTask.priority.slice(1)}`]}`}
                  />
                )}
                {currentMiniTask.icon && (
                  <span className={styles.widgetTaskIcon}>
                    <DynamicIcon name={currentMiniTask.icon} size={11} />
                  </span>
                )}
                <span className={styles.miniBarTaskText} title={currentMiniTask.title}>
                  {currentMiniTask.title}
                </span>
              </div>

              {pendingTasks.length > 1 && (
                <div className={styles.miniBarNav}>
                  <button
                    type="button"
                    className={styles.miniBarNavBtn}
                    onClick={() =>
                      setMiniTaskIndex((prev) => (prev > 0 ? prev - 1 : pendingTasks.length - 1))
                    }
                    title="Önceki görev"
                  >
                    <ChevronLeft size={11} />
                  </button>
                  <span>
                    {(miniTaskIndex % pendingTasks.length) + 1}/{pendingTasks.length}
                  </span>
                  <button
                    type="button"
                    className={styles.miniBarNavBtn}
                    onClick={() => setMiniTaskIndex((prev) => prev + 1)}
                    title="Sonraki görev"
                  >
                    <ChevronRight size={11} />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className={styles.miniBarEmpty}>
              <span>{totalCount > 0 ? 'Tümü tamamlandı! ✨' : 'Planın boş.'}</span>
              <button
                type="button"
                onClick={onExpandToFull}
                className={styles.miniBarOpenButton}
              >
                Uygulamayı Aç
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==========================================
  // STANDART WIDGET RENDER
  // ==========================================
  return (
    <div
      className={styles.widgetContainer}
      style={{
        backgroundColor: widgetBg,
      }}
    >
      <div className={styles.widgetTopSection}>
        <div className={styles.widgetHeader} data-tauri-drag-region>
          <div className={styles.brandGroup}>
            <span className={styles.brandMark} aria-hidden="true">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                <rect x="3" y="3" width="8" height="8" rx="2.5" fill="currentColor" opacity="0.95" />
                <rect x="13" y="3" width="8" height="8" rx="4" fill="currentColor" opacity="0.45" />
                <rect x="3" y="13" width="8" height="8" rx="4" fill="currentColor" opacity="0.45" />
                <rect x="13" y="13" width="8" height="8" rx="2.5" fill="currentColor" opacity="0.95" />
              </svg>
            </span>
            <span className={styles.brandText}>Dali</span>
            {formattedFocusClock && (
              <span className={styles.focusPill}>
                {formattedFocusClock}
              </span>
            )}
          </div>

          <div className={styles.headerControls}>
            {/* Ultra Mini Bar Toggle Button - Kullanıcı İçin Doğrudan Görünür! */}
            <button
              type="button"
              className={styles.controlButton}
              onClick={handleToggleMiniBar}
              title="Kompakt Mini Bar Moduna Geç"
              aria-label="Kompakt Mini Bar Moduna Geç"
            >
              <Minimize2 size={12} />
            </button>

            {/* Always on top / Pin */}
            <button
              type="button"
              className={`${styles.controlButton} ${isPinned ? styles.controlButtonActive : ''}`}
              onClick={handleTogglePin}
              title={isPinned ? 'Sabitlemeyi kaldır' : 'Her zaman üstte tut'}
              aria-label="Her zaman üstte tut"
            >
              <Pin size={12} style={{ transform: isPinned ? 'rotate(45deg)' : 'none' }} />
            </button>

            {/* Modüler Widget Ayarları (Boyut & Opacity & Görünüm) */}
            <Popover.Root>
              <Popover.Trigger asChild>
                <button
                  type="button"
                  className={styles.controlButton}
                  title="Widget özelleştirme (Boyut, Saydamlık)"
                  aria-label="Widget ayarları"
                >
                  <SlidersHorizontal size={12} />
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content className={styles.settingsPopover} side="bottom" align="end" sideOffset={6}>
                  <span className={styles.popoverTitle}>Widget Görünümü</span>

                  {/* Boyut Seçimi */}
                  <div className={styles.popoverRow}>
                    <span className={styles.popoverLabel}>Boyut</span>
                    <div className={styles.pillGroup}>
                      <button
                        type="button"
                        className={styles.pillButton}
                        onClick={handleToggleMiniBar}
                        title="Ultra Kompakt Yüzen Bar"
                      >
                        Mini Bar
                      </button>
                      {WIDGET_SIZES.map((sz) => (
                        <button
                          key={sz.id}
                          type="button"
                          className={`${styles.pillButton} ${
                            !isMiniBar && activeSize === sz.id ? styles.pillButtonActive : ''
                          }`}
                          onClick={() => handleSetSize(sz.id)}
                        >
                          {sz.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Saydamlık (Opacity) */}
                  <div className={styles.popoverRow}>
                    <span className={styles.popoverLabel}>Saydamlık: %{opacity}</span>
                    <div className={styles.pillGroup}>
                      {OPACITY_OPTIONS.map((op) => (
                        <button
                          key={op}
                          type="button"
                          className={`${styles.pillButton} ${
                            opacity === op ? styles.pillButtonActive : ''
                          }`}
                          onClick={() => handleSetOpacity(op)}
                        >
                          %{op}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Alıntı Gösterimi */}
                  <div className={styles.popoverRow} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className={styles.popoverLabel}>Günün Sözü</span>
                    <button
                      type="button"
                      className={`${styles.pillButton} ${showQuote ? styles.pillButtonActive : ''}`}
                      style={{ flex: 'none', padding: '3px 10px' }}
                      onClick={handleToggleShowQuote}
                    >
                      {showQuote ? 'Açık' : 'Kapalı'}
                    </button>
                  </div>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>

            <button
              type="button"
              className={styles.controlButton}
              onClick={onExpandToFull}
              title="Ana uygulamaya genişlet"
              aria-label="Ana uygulamaya genişlet"
            >
              <Maximize2 size={12} />
            </button>
            <button
              type="button"
              className={`${styles.controlButton} ${styles.closeButton}`}
              onClick={handleClose}
              title="Kapat (Sistem tepsisine küçültür)"
              aria-label="Kapat"
            >
              <X size={13} />
            </button>
          </div>
        </div>

        <div className={styles.dateHeaderRow}>
          <h2 className={styles.dateTitle}>{formatDisplayDate(todayStr)}</h2>
          {totalCount > 0 && (
            <span className={styles.ringBadge} title={`${completedCount} / ${totalCount} görev tamamlandı`}>
              <svg width="14" height="14" viewBox="0 0 20 20" className={styles.ringSvg} aria-hidden="true">
                <circle cx="10" cy="10" r="7.5" fill="none" strokeWidth="2.4" className={styles.ringTrack} />
                <circle
                  cx="10"
                  cy="10"
                  r="7.5"
                  fill="none"
                  strokeWidth="2.4"
                  strokeDasharray={2 * Math.PI * 7.5}
                  strokeDashoffset={2 * Math.PI * 7.5 * (1 - progressPercent / 100)}
                  className={styles.ringBar}
                />
              </svg>
              <span>{completedCount}/{totalCount}</span>
            </span>
          )}
        </div>

        <div className={styles.taskList}>
          {todayTasks.length === 0 ? (
            <div className={styles.emptyState}>
              Bugün için planın boş.
            </div>
          ) : (
            todayTasks.map((t) => (
              <div
                key={t.id}
                className={`${styles.widgetTaskRow} ${t.status === 'completed' ? styles.widgetTaskRowDone : ''}`}
              >
                <button
                  type="button"
                  className={`${styles.widgetTaskCheck} ${t.status === 'completed' ? styles.widgetTaskCheckDone : ''}`}
                  onClick={() => toggleTask(t.id)}
                  aria-label={t.status === 'completed' ? 'Tamamlanmadı yap' : 'Tamamla'}
                >
                  {t.status === 'completed' && <Check size={10} strokeWidth={2.6} />}
                </button>
                {t.priority && (
                  <span className={`${styles.widgetPriority} ${styles[`priority${t.priority[0].toUpperCase()}${t.priority.slice(1)}`]}`} />
                )}
                {t.icon && (
                  <span className={styles.widgetTaskIcon}>
                    <DynamicIcon name={t.icon} size={11} />
                  </span>
                )}
                <span
                  className={`${styles.widgetTaskTitle} ${t.status === 'completed' ? styles.widgetTaskTitleDone : ''}`}
                >
                  {t.title}
                </span>
                {t.reminder_at && (
                  <span className={styles.widgetTaskTime}>{t.reminder_at.slice(0, 5)}</span>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      <div className={styles.widgetBottomCluster}>
        {showQuote && quote && (
          <p
            className={styles.miniQuote}
            onClick={() => setQuote(QuoteService.getRandomQuote())}
            title="Tıkla ve yeni bir söz gör"
          >
            “{quote.text}” <span className={styles.miniQuoteAuthor}>— {quote.author}</span>
          </p>
        )}

        <div className={styles.widgetFooter}>
          {isAdding ? (
            <form onSubmit={handleQuickAdd} className={styles.quickAddForm}>
              <input
                type="text"
                autoFocus
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Yeni görev..."
                className={styles.quickAddInput}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setIsAdding(false);
                }}
              />
              <button
                type="submit"
                disabled={!newTitle.trim()}
                className={styles.quickAddSubmit}
              >
                Ekle
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setIsAdding(true)}
              className={styles.quickAddTrigger}
            >
              <Plus size={13} />
              <span>Görev ekle</span>
            </button>
          )}

          <button
            type="button"
            className={styles.openFullText}
            onClick={onExpandToFull}
          >
            Dali'yi Aç
          </button>
        </div>
      </div>
    </div>
  );
};
