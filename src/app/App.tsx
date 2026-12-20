import React, { lazy, Suspense, useState, useEffect, useCallback, useRef } from 'react';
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
import { localReceivableRepository } from '../repositories/localReceivableRepository';
import { NotificationService } from '../services/notificationService';
import { PinLockOverlay } from '../components/security/PinLockOverlay';
import { UpdaterService } from '../services/updaterService';
import { contextualAssistantPrompt } from '../services/aiNavigation';
import { notifyMascot, publishMascotStatus, subscribeMascot, type MascotCommand, type MascotStatus } from '../services/mascotBridge';

const AiAssistantView = lazy(() =>
  import('../features/assistant/AiAssistantView').then(({ AiAssistantView: view }) => ({ default: view }))
);
const FocusView = lazy(() => import('../features/focus/FocusView').then(({ FocusView: view }) => ({ default: view })));
const HabitsView = lazy(() => import('../features/habits/HabitsView').then(({ HabitsView: view }) => ({ default: view })));
const NotesView = lazy(() => import('../features/notes/NotesView').then(({ NotesView: view }) => ({ default: view })));
const RoutinesView = lazy(() => import('../features/routines/RoutinesView').then(({ RoutinesView: view }) => ({ default: view })));
const AnalyticsView = lazy(() => import('../features/analytics/AnalyticsView').then(({ AnalyticsView: view }) => ({ default: view })));
const CalendarView = lazy(() => import('../features/calendar/CalendarView').then(({ CalendarView: view }) => ({ default: view })));
const CompletedView = lazy(() => import('../features/completed/CompletedView').then(({ CompletedView: view }) => ({ default: view })));
const SettingsView = lazy(() => import('../features/settings/SettingsView').then(({ SettingsView: view }) => ({ default: view })));
const ProjectsView = lazy(() => import('../features/projects/ProjectsView').then(({ ProjectsView: view }) => ({ default: view })));
const ClientsView = lazy(() => import('../features/clients/ClientsView').then(({ ClientsView: view }) => ({ default: view })));
const InstitutionsView = lazy(() => import('../features/institutions/InstitutionsView').then(({ InstitutionsView: view }) => ({ default: view })));
const InstitutionContentView = lazy(() => import('../features/institutionContent/InstitutionContentView').then(({ InstitutionContentView: view }) => ({ default: view })));
const BacklogView = lazy(() => import('../features/backlog/BacklogView').then(({ BacklogView: view }) => ({ default: view })));
const WeeklyPlannerView = lazy(() => import('../features/weekly/WeeklyPlannerView').then(({ WeeklyPlannerView: view }) => ({ default: view })));
const SpecialDaysView = lazy(() => import('../features/specialDays/SpecialDaysView').then(({ SpecialDaysView: view }) => ({ default: view })));
const MediaDownloaderView = lazy(() => import('../features/media/MediaDownloaderView').then(({ MediaDownloaderView: view }) => ({ default: view })));
const ClipboardView = lazy(() => import('../features/clipboard/ClipboardView').then(({ ClipboardView: view }) => ({ default: view })));
const CapturesView = lazy(() => import('../features/captures/CapturesView').then(({ CapturesView: view }) => ({ default: view })));
const ScreenCaptureEditor = lazy(() => import('../features/captures/ScreenCaptureEditor').then(({ ScreenCaptureEditor: view }) => ({ default: view })));
const PdfToolsView = lazy(() => import('../features/pdf/PdfToolsView').then(({ PdfToolsView: view }) => ({ default: view })));
const ImageToolsView = lazy(() => import('../features/imageTools/ImageToolsView').then(({ ImageToolsView: view }) => ({ default: view })));
const ActivityTrackerView = lazy(() => import('../features/activity/ActivityTrackerView').then(({ ActivityTrackerView: view }) => ({ default: view })));
const CompanionWidget = lazy(() => import('../features/widget/CompanionWidget').then(({ CompanionWidget: view }) => ({ default: view })));
const QuickCaptureModal = lazy(() => import('../components/capture/QuickCaptureModal').then(({ QuickCaptureModal: view }) => ({ default: view })));
const CommandPalette = lazy(() => import('../components/command/CommandPalette').then(({ CommandPalette: view }) => ({ default: view })));
const OnboardingModal = lazy(() => import('../components/onboarding/OnboardingModal').then(({ OnboardingModal: view }) => ({ default: view })));
const DailyShutdownModal = lazy(() => import('../components/rituals/DailyShutdownModal').then(({ DailyShutdownModal: view }) => ({ default: view })));
const WeeklyReviewModal = lazy(() => import('../components/rituals/WeeklyReviewModal').then(({ WeeklyReviewModal: view }) => ({ default: view })));
const UpdatePromptModal = lazy(() => import('../components/ui/UpdatePromptModal').then(({ UpdatePromptModal: view }) => ({ default: view })));
const MascotWindow = lazy(() => import('../features/mascot/MascotWindow').then(({ MascotWindow: view }) => ({ default: view })));

const LoadingScreen: React.FC = () => (
  <div role="status" style={{ display: 'grid', placeItems: 'center', minHeight: '60vh', color: 'var(--text-secondary)' }}>
    Dali ekranı hazırlanıyor…
  </div>
);

const DaliApp: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('today');
  const [assistantArchiveSource, setAssistantArchiveSource] = useState<{ type: string; id: string } | null>(null);
  const [assistantInitialPrompt, setAssistantInitialPrompt] = useState('');
  const [pendingProjectId, setPendingProjectId] = useState<string | null>(null);
  const [pendingNoteId, setPendingNoteId] = useState<string | null>(null);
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
    selectedDate,
    settings,
    updateSettings,
    allTasks,
    isLoading,
  } = useTasks();
  const { timeLeft, totalSeconds, isRunning, togglePlay, mode: timerMode } = useFocus();

  const clearAssistantInitialPrompt = useCallback(() => setAssistantInitialPrompt(''), []);
  const openAssistantSource = useCallback((type: string, id: string) => {
    setAssistantArchiveSource({ type, id });
    setActiveTab(type === 'captures' ? 'captures' : 'clipboard');
  }, []);
  const askDaliAboutCurrentView = useCallback(() => {
    const prompt = contextualAssistantPrompt(activeTab, selectedDate);
    if (!prompt) return;
    setAssistantInitialPrompt(prompt);
    setActiveTab('assistant');
  }, [activeTab, selectedDate]);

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


  // Şifre alanlarına odaklanınca maskot gözlerini kapatır (privacy modu)
  useEffect(() => {
    if (windowMode !== 'main' || !isTauri()) return;
    const isPasswordInput = (el: EventTarget | null) =>
      el instanceof HTMLInputElement && el.type === 'password';

    const onFocusIn = (e: FocusEvent) => {
      if (isPasswordInput(e.target)) {
        void notifyMascot('password_focus');
      }
    };
    const onFocusOut = (e: FocusEvent) => {
      if (isPasswordInput(e.target)) {
        window.setTimeout(() => {
          if (!isPasswordInput(document.activeElement)) {
            void notifyMascot('password_blur');
          }
        }, 60);
      }
    };

    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    return () => {
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', onFocusOut, true);
    };
  }, [windowMode]);

  // Çalışma Paketi & Kurumlar -> Proje / Not / Odak doğrudan geçiş olayları
  useEffect(() => {
    if (windowMode !== 'main') return;
    const onOpenProject = (e: Event) => {
      const projectId = (e as CustomEvent<{ projectId?: string }>).detail?.projectId;
      if (projectId) {
        setPendingProjectId(projectId);
      }
      setActiveTab('projects');
    };
    const onOpenNote = (e: Event) => {
      const noteId = (e as CustomEvent<{ noteId?: string }>).detail?.noteId;
      if (noteId) {
        setPendingNoteId(noteId);
      }
      setActiveTab('notes');
    };
    const onOpenFocus = () => {
      setActiveTab('focus');
    };
    const onNavigateTab = (e: Event) => {
      const tab = (e as CustomEvent<{ tab?: ActiveTab }>).detail?.tab;
      if (tab) {
        setActiveTab(tab);
      }
    };

    window.addEventListener('dali:open-project', onOpenProject);
    window.addEventListener('dali:open-note', onOpenNote);
    window.addEventListener('dali:open-focus', onOpenFocus);
    window.addEventListener('dali:navigate-tab', onNavigateTab);
    return () => {
      window.removeEventListener('dali:open-project', onOpenProject);
      window.removeEventListener('dali:open-note', onOpenNote);
      window.removeEventListener('dali:open-focus', onOpenFocus);
      window.removeEventListener('dali:navigate-tab', onNavigateTab);
    };
  }, [windowMode]);

  useEffect(() => {
    if (windowMode !== 'main' || !isTauri()) return;
    let unlisten: (() => void) | undefined;
    listen('dali://mascot-hidden-by-user', () => {
      void updateSettings({ mascot_enabled: false });
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});
    return () => {
      unlisten?.();
    };
  }, [windowMode, updateSettings]);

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

  // Only send progress and timer state to the transparent window, never task text.
  const mascotEnabled = settings.mascot_enabled ?? true;
  const mascotStatus = React.useMemo<MascotStatus>(() => {
    const today = isPinLocked ? [] : allTasks.filter(task => task.scheduled_date === todayStr);
    return {
      enabled: mascotEnabled,
      locked: isPinLocked,
      roam: settings.mascot_roam ?? true,
      bubbles: settings.mascot_bubbles ?? true,
      scale: settings.mascot_scale ?? .85,
      outfit: settings.mascot_outfit ?? 'artist',
      completed: today.filter(task => task.status === 'completed').length,
      total: today.length,
      timer: isPinLocked || settings.enabled_modules?.focus === false ? null : {
        running: isRunning, remaining: timeLeft, total: totalSeconds, isBreak: timerMode !== 'focus',
      },
    };
  }, [allTasks, todayStr, settings, isPinLocked, mascotEnabled, isRunning, timeLeft, totalSeconds, timerMode]);

  const mascotCommand = useRef<(action: MascotCommand) => void>(() => {});
  mascotCommand.current = async action => {
    if (action === 'ready') return publishMascotStatus(mascotStatus);
    if (!mascotEnabled) return;
    if (isPinLocked) return invokeTauri('show_window');
    if (action === 'timer') {
      if (mascotStatus.timer) togglePlay();
    } else if (action === 'roam') {
      await updateSettings({ mascot_roam: !mascotStatus.roam });
    } else if (action === 'bubbles') {
      await updateSettings({ mascot_bubbles: !mascotStatus.bubbles });
    } else if (action === 'today' || action === 'assistant') {
      await handleExitWidgetMode();
      if (action === 'today') setSelectedDate(todayStr);
      setActiveTab(action);
      await invokeTauri('show_window');
    }
  };

  useEffect(() => {
    if (windowMode !== 'main' || !isTauri()) return;
    return subscribeMascot<MascotCommand>('dali://mascot-command', action => mascotCommand.current(action));
  }, [windowMode]);

  useEffect(() => {
    if (windowMode !== 'main' || !isTauri() || isLoading) return;
    const timer = window.setTimeout(() => {
      void invoke(mascotEnabled ? 'show_mascot_window' : 'hide_mascot_window').catch(() => {});
    }, 250);
    return () => window.clearTimeout(timer);
  }, [windowMode, isLoading, mascotEnabled]);

  useEffect(() => {
    if (windowMode === 'main' && isTauri()) void publishMascotStatus(mascotStatus);
  }, [windowMode, mascotStatus]);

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
        <Suspense fallback={<LoadingScreen />}>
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
        </Suspense>
      </ErrorBoundary>
    );
  }

  if (windowMode === 'screen-capture') {
    return (
      <ErrorBoundary>
        <Suspense fallback={<LoadingScreen />}><ScreenCaptureEditor /></Suspense>
      </ErrorBoundary>
    );
  }

  if (windowMode === 'clipboard') {
    return (
      <ErrorBoundary>
        <Suspense fallback={<LoadingScreen />}>
          <ClipboardView
            compact
            onCloseWindow={() => {
              invokeTauri('close_clipboard_window');
            }}
          />
        </Suspense>
      </ErrorBoundary>
    );
  }

  if (isWidgetMode) {
    return <Suspense fallback={<LoadingScreen />}><CompanionWidget onExpandToFull={handleExitWidgetMode} /></Suspense>;
  }

  return (
    <AppLayout
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onToggleWidgetMode={handleEnterWidgetMode}
      onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
      onOpenQuickCapture={handleOpenQuickCapture}
      focusBadge={focusBadge}
      onAskDali={askDaliAboutCurrentView}
      immersive={false}
      wide={
        activeTab === 'today' ||
        activeTab === 'weekly' ||
        activeTab === 'backlog' ||
        activeTab === 'calendar' ||
        activeTab === 'projects' ||
        activeTab === 'institutions' ||
        activeTab === 'institution_content' ||
        activeTab === 'notes' ||
        activeTab === 'analytics' ||
        activeTab === 'special_days' ||
        activeTab === 'media' ||
        activeTab === 'clipboard' ||
        activeTab === 'captures' ||
        activeTab === 'pdf_tools' ||
        activeTab === 'image_tools' ||
        activeTab === 'time_tracker' ||
        activeTab === 'assistant' ||
        activeTab === 'settings'
      }
    >
      <Suspense fallback={<LoadingScreen />}>
      {activeTab === 'assistant' && (
        <Suspense fallback={
          <div role="status" style={{ display: 'grid', placeItems: 'center', minHeight: '60vh', color: 'var(--text-secondary)' }}>
            Dali yardımcısı hazırlanıyor…
          </div>
        }>
          <AiAssistantView
            initialPrompt={assistantInitialPrompt}
            onInitialPromptConsumed={clearAssistantInitialPrompt}
            onOpenSource={openAssistantSource}
          />
        </Suspense>
      )}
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
      {activeTab === 'clipboard' && <ClipboardView openEntryId={assistantArchiveSource?.type === 'clipboard' ? assistantArchiveSource.id : null} onEntryOpened={() => setAssistantArchiveSource(null)} />}
      {activeTab === 'captures' && <CapturesView openCaptureId={assistantArchiveSource?.type === 'captures' ? assistantArchiveSource.id : null} onCaptureOpened={() => setAssistantArchiveSource(null)} />}
      {activeTab === 'pdf_tools' && <PdfToolsView />}
      {activeTab === 'image_tools' && <ImageToolsView />}
      {activeTab === 'time_tracker' && <ActivityTrackerView />}
      {activeTab === 'projects' && (
        <ProjectsView
          initialProjectId={pendingProjectId}
          onProjectOpened={() => setPendingProjectId(null)}
        />
      )}
      {activeTab === 'clients' && <ClientsView />}
      {activeTab === 'institutions' && <InstitutionsView />}
      {activeTab === 'institution_content' && <InstitutionContentView />}
      {activeTab === 'focus' && <FocusView />}
      {activeTab === 'habits' && <HabitsView />}
      {activeTab === 'notes' && (
        <NotesView
          initialNoteId={pendingNoteId}
          onNoteOpened={() => setPendingNoteId(null)}
        />
      )}
      {activeTab === 'routines' && <RoutinesView />}
      {activeTab === 'analytics' && <AnalyticsView />}
      {activeTab === 'completed' && <CompletedView />}
      {activeTab === 'settings' && <SettingsView />}
      </Suspense>

      {/* Global Raycast / Spotlight Hızlı Yakalama Modalı (Ctrl + Space) */}
      {isQuickCaptureOpen && <Suspense fallback={null}><QuickCaptureModal
        isOpen={isQuickCaptureOpen}
        todayStr={todayStr}
        onClose={handleCloseQuickCapture}
        onAddTask={addTask}
      /></Suspense>}

      {isCommandPaletteOpen && <Suspense fallback={null}><CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onNavigate={setActiveTab}
        onOpenQuickCapture={handleOpenQuickCapture}
        onToggleWidgetMode={handleEnterWidgetMode}
        onOpenOnboarding={() => setIsWizardOpen(true)}
        onOpenDailyShutdown={() => setIsShutdownOpen(true)}
        onOpenWeeklyReview={() => setIsWeeklyReviewOpen(true)}
      /></Suspense>}

      {isShutdownOpen && <Suspense fallback={null}><DailyShutdownModal
        isOpen={isShutdownOpen}
        onClose={() => setIsShutdownOpen(false)}
      /></Suspense>}

      {isWeeklyReviewOpen && <Suspense fallback={null}><WeeklyReviewModal
        isOpen={isWeeklyReviewOpen}
        onClose={() => setIsWeeklyReviewOpen(false)}
      /></Suspense>}

      {isWizardOpen && <Suspense fallback={null}><OnboardingModal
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
      /></Suspense>}

      {settings.pin_lock_enabled && settings.pin_hash && !pinUnlocked && (
        <PinLockOverlay
          pinHash={settings.pin_hash}
          onUnlock={() => setPinUnlocked(true)}
        />
      )}

      {availableUpdate && (
        <Suspense fallback={null}><UpdatePromptModal
          isOpen={Boolean(availableUpdate)}
          version={availableUpdate.version}
          notes={availableUpdate.notes}
          onClose={() => setAvailableUpdate(null)}
        /></Suspense>
      )}
    </AppLayout>
  );
};

export const App: React.FC = () => {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'mascot' || params.get('window') === 'mascot') {
      return (
        <ErrorBoundary>
          <Suspense fallback={null}>
            <MascotWindow />
          </Suspense>
        </ErrorBoundary>
      );
    }
  }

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
