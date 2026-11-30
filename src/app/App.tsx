import React, { useState, useEffect, useCallback, useRef } from 'react';
import { listen } from '@tauri-apps/api/event';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { ThemeProvider } from './providers/ThemeProvider';
import { TaskProvider, useTasks } from './providers/TaskProvider';
import { FocusProvider, useFocus } from './providers/FocusProvider';
import { DialogProvider } from './providers/DialogProvider';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import { AppLayout } from '../components/layout/AppLayout';
import { ActiveTab } from '../components/layout/Sidebar';
import { TodayView } from '../features/today/TodayView';
import { FocusView } from '../features/focus/FocusView';
import { HabitsView } from '../features/habits/HabitsView';
import { NotesView } from '../features/notes/NotesView';
import { RoutinesView } from '../features/routines/RoutinesView';
import { AnalyticsView } from '../features/analytics/AnalyticsView';
import { CalendarView } from '../features/calendar/CalendarView';
import { CompletedView } from '../features/completed/CompletedView';
import { SettingsView } from '../features/settings/SettingsView';
import { ProjectsView } from '../features/projects/ProjectsView';
import { ClientsView } from '../features/clients/ClientsView';
import { BacklogView } from '../features/backlog/BacklogView';
import { WeeklyPlannerView } from '../features/weekly/WeeklyPlannerView';
import { SpecialDaysView } from '../features/specialDays/SpecialDaysView';
import { MediaDownloaderView } from '../features/media/MediaDownloaderView';
import { ClipboardView } from '../features/clipboard/ClipboardView';
import { CapturesView } from '../features/captures/CapturesView';
import { ScreenCaptureEditor } from '../features/captures/ScreenCaptureEditor';
import { PdfToolsView } from '../features/pdf/PdfToolsView';
import { ActivityTrackerView } from '../features/activity/ActivityTrackerView';
import { localReceivableRepository } from '../repositories/localReceivableRepository';
import { NotificationService } from '../services/notificationService';
import { CompanionWidget } from '../features/widget/CompanionWidget';
import { QuickCaptureModal } from '../components/capture/QuickCaptureModal';
import { CommandPalette } from '../components/command/CommandPalette';
import { PinLockOverlay } from '../components/security/PinLockOverlay';
import { OnboardingModal } from '../components/onboarding/OnboardingModal';
import { DailyShutdownModal } from '../components/rituals/DailyShutdownModal';
import { WeeklyReviewModal } from '../components/rituals/WeeklyReviewModal';
import { UpdatePromptModal } from '../components/ui/UpdatePromptModal';
import { UpdaterService } from '../services/updaterService';

const DaliApp: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('today');
  const [isQuickCaptureOpen, setIsQuickCaptureOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isShutdownOpen, setIsShutdownOpen] = useState(false);
  const [isWeeklyReviewOpen, setIsWeeklyReviewOpen] = useState(false);
  const [windowMode] = useState<'main' | 'widget' | 'capture' | 'clipboard' | 'screen-capture'>(() => {
    if (typeof window !== 'undefined') {
      const mode = new URLSearchParams(window.location.search).get('mode');
      if (mode === 'widget') return 'widget';
      if (mode === 'capture') return 'capture';
      if (mode === 'clipboard') return 'clipboard';
      if (mode === 'screen-capture') return 'screen-capture';
    }
    return 'main';
  });
  const [isSingleWindowWidget, setIsSingleWindowWidget] = useState(false);
  const isWidgetMode = windowMode === 'widget' || isSingleWindowWidget;

  const {
    addTask,
    todayStr,
    setSelectedDate,
    settings,
    updateSettings,
    allTasks,
    isLoading,
  } = useTasks();
  const { timeLeft, totalSeconds, isRunning } = useFocus();

  const focusBadge =
    isRunning || timeLeft < totalSeconds ? (
      <button
        type="button"
        onClick={() => setActiveTab('focus')}
        title="Odak ekranına git"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          height: 26,
          padding: '0 10px',
          borderRadius: '999px',
          border: '1px solid color-mix(in srgb, var(--accent) 45%, var(--border))',
          background: 'var(--accent-soft)',
          color: 'var(--accent)',
          fontFamily: 'var(--font-mono)',
          fontSize: '11px',
          fontWeight: 600,
          cursor: 'pointer',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            backgroundColor: isRunning ? 'var(--accent)' : 'var(--text-muted)',
          }}
        />
        {`${String(Math.floor(timeLeft / 60)).padStart(2, '0')}:${String(timeLeft % 60).padStart(2, '0')}`}
      </button>
    ) : null;
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [hasAutoCheckedOnboarding, setHasAutoCheckedOnboarding] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<{
    version: string;
    notes?: string;
  } | null>(null);
  const isPinLocked = Boolean(settings.pin_lock_enabled && settings.pin_hash && !pinUnlocked);

  useEffect(() => {
    if (windowMode !== 'main' || !isTauri()) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      UpdaterService.checkForUpdates()
        .then((res) => {
          if (!cancelled && res.available && res.version) {
            setAvailableUpdate({
              version: res.version,
              notes: res.notes,
            });
          }
        })
        .catch(() => {});
    }, 1500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [windowMode]);

  useEffect(() => {
    if (windowMode !== 'main' || isLoading) return;
    try {
      const notifiedDate = localStorage.getItem('dali_receivable_notified_date');
      if (notifiedDate === todayStr) return;
      const dueList = localReceivableRepository.getDueAlerts(todayStr);
      if (dueList.length > 0) {
        localStorage.setItem('dali_receivable_notified_date', todayStr);
        NotificationService.sendNotification(
          'Dali · Vadesi Gelen Alacak Uyarısı',
          `${dueList.length} adet ödenmemiş alacağın son ödeme tarihi geldi veya geçti.`
        ).catch(() => {});
      }
    } catch {
      // ignore
    }
  }, [windowMode, isLoading, todayStr]);

  useEffect(() => {
    if (!settings.pin_lock_enabled || !settings.pin_hash) {
      setPinUnlocked(true);
    }
  }, [settings.pin_lock_enabled, settings.pin_hash]);

  useEffect(() => {
    if (!isTauri()) return;
    invoke('set_pin_locked', { locked: isPinLocked }).catch(() => {});
  }, [isPinLocked]);

  useEffect(() => {
    const handler = () => setIsWizardOpen(true);
    window.addEventListener('dali:open-onboarding', handler);
    return () => window.removeEventListener('dali:open-onboarding', handler);
  }, []);

  useEffect(() => {
    if (isLoading || hasAutoCheckedOnboarding) return;
    setHasAutoCheckedOnboarding(true);
    if (
      isTauri() &&
      !settings.onboarding_completed &&
      allTasks.length === 0 &&
      !isWidgetMode
    ) {
      setIsWizardOpen(true);
    }
  }, [isLoading, hasAutoCheckedOnboarding, settings.onboarding_completed, allTasks.length, isWidgetMode]);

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
      // Standart web fallback
    }
    return null;
  };

  const handleEnterWidgetMode = useCallback(async () => {
    setIsSingleWindowWidget(true);
    await invokeTauri('enter_widget_mode');
  }, []);

  const handleExitWidgetMode = useCallback(async () => {
    if (windowMode === 'widget' && isTauri()) {
      await invokeTauri('show_window');
      await invokeTauri('close_widget_window');
      return;
    }
    if (isSingleWindowWidget) {
      setIsSingleWindowWidget(false);
      await invokeTauri('exit_widget_mode');
    }
  }, [windowMode, isSingleWindowWidget]);

  const [captureSessionSeq, setCaptureSessionSeq] = useState(0);

  useEffect(() => {
    if (windowMode !== 'capture' || !isTauri()) return;
    let unlisten: (() => void) | undefined;
    listen('dali://capture-opened', () => {
      setCaptureSessionSeq((s) => s + 1);
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, [windowMode]);

  const lastQuickToggleRef = useRef(0);

  const toggleInAppQuickCapture = useCallback(async (forceOpen?: boolean) => {
    const now = Date.now();
    if (now - lastQuickToggleRef.current < 220) return;
    lastQuickToggleRef.current = now;

    if (isTauri() && windowMode === 'main') {
      try {
        if (forceOpen === false) {
          await invoke('close_quick_capture_window');
        } else {
          await invoke('open_quick_capture_window');
        }
        return;
      } catch {
        // Fallback to in-app Spotlight modal
      }
    }
    setIsQuickCaptureOpen((prev) => (typeof forceOpen === 'boolean' ? forceOpen : !prev));
  }, [windowMode]);

  const handleOpenQuickCapture = useCallback(() => {
    void toggleInAppQuickCapture(true);
  }, [toggleInAppQuickCapture]);

  const handleCloseQuickCapture = useCallback(() => {
    setIsQuickCaptureOpen(false);
  }, []);

  // Tauri Global Shortcut Event Dinleyicileri (Ctrl+Space & Tray Widget Toggle)
  useEffect(() => {
    if (!isTauri()) return;

    let unlistenCapture: (() => void) | undefined;
    let unlistenWidget: (() => void) | undefined;

    const setupTauriEvents = async () => {
      try {
        unlistenCapture = await listen('trigger-quick-capture', () => {
          if (isPinLocked) return;
          toggleInAppQuickCapture();
        });
        unlistenWidget = await listen('dali://toggle-widget-mode', () => {
          if (isPinLocked) return;
          if (isSingleWindowWidget) {
            void handleExitWidgetMode();
          } else {
            void handleEnterWidgetMode();
          }
        });
      } catch (err) {
        console.warn('Tauri event dinleyicisi başlatılamadı:', err);
      }
    };

    setupTauriEvents();

    return () => {
      if (unlistenCapture) unlistenCapture();
      if (unlistenWidget) unlistenWidget();
    };
  }, [toggleInAppQuickCapture, isPinLocked, isSingleWindowWidget, handleEnterWidgetMode, handleExitWidgetMode]);

  // Genel Klavye Kısayolları (Ctrl+K, Ctrl+Space, Ctrl+., Ctrl+1, Ctrl+2, Ctrl+3, Ctrl+,, Ctrl+M)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isPinLocked) return;
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === 'k') {
          e.preventDefault();
          setIsCommandPaletteOpen((prev) => !prev);
        } else if (e.code === 'Space' || e.key === ' ' || (e.code === 'Period' && !e.shiftKey && !e.altKey)) {
          e.preventDefault();
          e.stopPropagation();
          toggleInAppQuickCapture();
        } else if (e.key === '1') {
          e.preventDefault();
          handleExitWidgetMode();
          setActiveTab('today');
        } else if (e.key === '2') {
          e.preventDefault();
          handleExitWidgetMode();
          setActiveTab('calendar');
        } else if (e.key === '3') {
          e.preventDefault();
          handleExitWidgetMode();
          setActiveTab('completed');
        } else if (e.key === ',') {
          e.preventDefault();
          handleExitWidgetMode();
          setActiveTab('settings');
        } else if (e.key.toLowerCase() === 'm') {
          e.preventDefault();
          if (windowMode === 'screen-capture') {
    return (
      <ErrorBoundary>
        <ScreenCaptureEditor />
      </ErrorBoundary>
    );
  }

  if (windowMode === 'clipboard') {
    return (
      <ErrorBoundary>
        <ClipboardView
          compact
          onCloseWindow={() => {
            invokeTauri('close_clipboard_window');
          }}
        />
      </ErrorBoundary>
    );
  }

  if (isWidgetMode) {
            handleExitWidgetMode();
          } else {
            handleEnterWidgetMode();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [
    isPinLocked,
    toggleInAppQuickCapture,
    isWidgetMode,
    handleEnterWidgetMode,
    handleExitWidgetMode,
  ]);

  if (isPinLocked && settings.pin_hash) {
    return (
      <PinLockOverlay
        pinHash={settings.pin_hash}
        onUnlock={() => setPinUnlocked(true)}
      />
    );
  }

  if (windowMode === 'capture') {
    return (
      <ErrorBoundary>
        <QuickCaptureModal
          key={captureSessionSeq}
          isOpen={true}
          standalone={true}
          todayStr={todayStr}
          onClose={() => {
            invokeTauri('close_quick_capture_window');
          }}
          onAddTask={addTask}
        />
      </ErrorBoundary>
    );
  }

  if (windowMode === 'screen-capture') {
    return (
      <ErrorBoundary>
        <ScreenCaptureEditor />
      </ErrorBoundary>
    );
  }

  if (windowMode === 'clipboard') {
    return (
      <ErrorBoundary>
        <ClipboardView
          compact
          onCloseWindow={() => {
            invokeTauri('close_clipboard_window');
          }}
        />
      </ErrorBoundary>
    );
  }

  if (isWidgetMode) {
    return <CompanionWidget onExpandToFull={handleExitWidgetMode} />;
  }

  return (
    <AppLayout
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onToggleWidgetMode={handleEnterWidgetMode}
      onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
      onOpenQuickCapture={handleOpenQuickCapture}
      focusBadge={focusBadge}
      immersive={activeTab === 'clients'}
      wide={
        activeTab === 'today' ||
        activeTab === 'weekly' ||
        activeTab === 'backlog' ||
        activeTab === 'calendar' ||
        activeTab === 'projects' ||
        activeTab === 'notes' ||
        activeTab === 'analytics' ||
        activeTab === 'special_days' ||
        activeTab === 'media' ||
        activeTab === 'clipboard' ||
        activeTab === 'captures' ||
        activeTab === 'pdf_tools' ||
        activeTab === 'time_tracker' ||
        activeTab === 'settings'
      }
    >
      {activeTab === 'today' && (
        <TodayView onOpenDailyShutdown={() => setIsShutdownOpen(true)} />
      )}
      {activeTab === 'backlog' && <BacklogView onOpenToday={() => setActiveTab('today')} />}
      {activeTab === 'weekly' && (
        <WeeklyPlannerView
          onOpenDayInTodayView={(dateStr) => {
            setSelectedDate(dateStr);
            setActiveTab('today');
          }}
          onOpenWeeklyReview={() => setIsWeeklyReviewOpen(true)}
        />
      )}
      {activeTab === 'calendar' && (
        <CalendarView
          onOpenDayInTodayView={(dateStr) => {
            setSelectedDate(dateStr);
            setActiveTab('today');
          }}
        />
      )}
      {activeTab === 'special_days' && <SpecialDaysView />}
      {activeTab === 'media' && <MediaDownloaderView />}
      {activeTab === 'clipboard' && <ClipboardView />}
      {activeTab === 'captures' && <CapturesView />}
      {activeTab === 'pdf_tools' && <PdfToolsView />}
      {activeTab === 'time_tracker' && <ActivityTrackerView />}
      {activeTab === 'projects' && <ProjectsView />}
      {activeTab === 'clients' && <ClientsView onBack={() => setActiveTab('today')} />}
      {activeTab === 'focus' && <FocusView />}
      {activeTab === 'habits' && <HabitsView />}
      {activeTab === 'notes' && <NotesView />}
      {activeTab === 'routines' && <RoutinesView />}
      {activeTab === 'analytics' && <AnalyticsView />}
      {activeTab === 'completed' && <CompletedView />}
      {activeTab === 'settings' && <SettingsView />}

      {/* Global Raycast / Spotlight Hızlı Yakalama Modalı (Ctrl + Space) */}
      <QuickCaptureModal
        isOpen={isQuickCaptureOpen}
        todayStr={todayStr}
        onClose={handleCloseQuickCapture}
        onAddTask={addTask}
      />

      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onNavigate={setActiveTab}
        onOpenQuickCapture={handleOpenQuickCapture}
        onToggleWidgetMode={handleEnterWidgetMode}
        onOpenOnboarding={() => setIsWizardOpen(true)}
        onOpenDailyShutdown={() => setIsShutdownOpen(true)}
        onOpenWeeklyReview={() => setIsWeeklyReviewOpen(true)}
      />

      <DailyShutdownModal
        isOpen={isShutdownOpen}
        onClose={() => setIsShutdownOpen(false)}
      />

      <WeeklyReviewModal
        isOpen={isWeeklyReviewOpen}
        onClose={() => setIsWeeklyReviewOpen(false)}
      />

      <OnboardingModal
        isOpen={isWizardOpen}
        initialSettings={settings}
        onComplete={async (updates) => {
          await updateSettings(updates);
          setIsWizardOpen(false);
        }}
        onSkip={async () => {
          await updateSettings({ onboarding_completed: true });
          setIsWizardOpen(false);
        }}
      />

      {settings.pin_lock_enabled && settings.pin_hash && !pinUnlocked && (
        <PinLockOverlay
          pinHash={settings.pin_hash}
          onUnlock={() => setPinUnlocked(true)}
        />
      )}

      {availableUpdate && (
        <UpdatePromptModal
          isOpen={Boolean(availableUpdate)}
          version={availableUpdate.version}
          notes={availableUpdate.notes}
          onClose={() => setAvailableUpdate(null)}
        />
      )}
    </AppLayout>
  );
};

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <DialogProvider>
          <TaskProvider>
            <FocusProvider>
              <DaliApp />
            </FocusProvider>
          </TaskProvider>
        </DialogProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
};

export default App;
