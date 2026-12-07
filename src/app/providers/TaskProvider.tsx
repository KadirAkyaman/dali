import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { notifyMascot } from '../../services/mascotBridge';
import { listen } from '@tauri-apps/api/event';
import { Task, CreateTaskDTO, UpdateTaskDTO } from '../../types/task';
import { Project } from '../../types/project';
import { AppSettings, DEFAULT_APP_SETTINGS } from '../../types/settings';
import { TaskService } from '../../domain/task/taskService';
import { buildOccurrenceMetadata, getOccurrenceIdentity, isOccurrenceSkipped, readOccurrenceMetadata } from '../../domain/task/occurrenceMetadata';
import { RolloverService } from '../../domain/rollover/rolloverService';
import { ReminderService } from '../../domain/reminder/reminderService';
import { RecurrenceService } from '../../domain/recurrence/recurrenceService';
import {
  buildSubtasksFromRoutine,
  DayRoutine,
  doesMonthlyRoutineMatchDate,
  MonthlyRoutineItem,
  RoutineTaskItem,
} from '../../types/routine';
import { RecurrenceRule } from '../../types/recurrence';
import {
  LocalTaskRepository,
  LocalTaskEventRepository,
  LocalSettingsRepository,
  LocalRecurrenceRepository,
} from '../../repositories/localRepository';
import { localProjectRepository } from '../../repositories/localProjectRepository';
import { localClientRepository } from '../../repositories/localClientRepository';
import { localSpecialDayRepository } from '../../repositories/localSpecialDayRepository';
import { getAlertSpecialDays } from '../../domain/specialDays/specialDayService';
import { SPECIAL_DAY_CATEGORIES } from '../../types/specialDay';
import { NotificationService } from '../../services/notificationService';
import { persistCollection, subscribeToExternalDataChanges, syncAutostartSetting } from '../../services/storageBridge';
import { getTodayDateString, isPastDate } from '../../domain/date/dateService';
import { addDays, parseISO, format } from 'date-fns';

export interface FeedbackAction {
  message: string;
  onUndo?: () => Promise<void>;
  actionLabel?: string;
}

export type AddTaskInput = Omit<CreateTaskDTO, 'scheduled_date'> & {
  scheduled_date?: string | null;
  recurrence_interval?: number;
  recurrence_weekdays?: number[];
  recurrence_month_day?: number | null;
  recurrence_end_date?: string | null;
};

interface TaskContextType {
  todayStr: string;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  tasks: Task[];
  allTasks: Task[];
  backlogTasks: Task[];
  projects: Project[];
  projectsById: Record<string, Project>;
  refreshProjects: () => void;
  recurrenceRules: RecurrenceRule[];
  refreshRecurrenceRules: () => Promise<void>;
  updateRecurrenceRule: (id: string, updates: Partial<RecurrenceRule>) => Promise<void>;
  deleteRecurrenceRule: (id: string) => Promise<void>;
  settings: AppSettings;
  updateSettings: (updates: Partial<AppSettings>) => Promise<AppSettings>;
  isLoading: boolean;
  isReadOnly: boolean;
  feedback: FeedbackAction | null;
  clearFeedback: () => void;
  setFeedback: (msg: string, onUndo?: () => Promise<void>, actionLabel?: string) => void;
  addTask: (dto: AddTaskInput) => Promise<void>;
  addTaskWithResult: (dto: AddTaskInput) => Promise<string | undefined>;
  createRecurringTaskWithResult: (dto: AddTaskInput & { recurrence_frequency: NonNullable<AddTaskInput['recurrence_frequency']> }) => Promise<{ ruleId: string; taskId?: string }>;
  toggleTask: (id: string) => Promise<void>;
  updateTask: (id: string, updates: UpdateTaskDTO) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  moveTaskToDate: (id: string, targetDate: string | null) => Promise<void>;
  snoozeTaskToTomorrow: (id: string) => Promise<void>;
  snoozeTaskReminder: (id: string, minutes?: number) => Promise<void>;
  bulkCompleteTasks: (ids: string[]) => Promise<void>;
  bulkMoveTasksToDate: (ids: string[], targetDate: string | null) => Promise<void>;
  bulkDeleteTasks: (ids: string[]) => Promise<void>;
  reorderTasks: (orderedTaskIds: string[]) => Promise<void>;
  refreshTasks: () => Promise<void>;
  exportData: (options?: { includeSecrets?: boolean }) => Promise<string>;
  importData: (jsonStr: string) => Promise<void>;
}

const TaskContext = createContext<TaskContextType | undefined>(undefined);

const taskRepo = new LocalTaskRepository();
const eventRepo = new LocalTaskEventRepository();
const settingsRepo = new LocalSettingsRepository();
const recurrenceRepo = new LocalRecurrenceRepository();

const taskService = new TaskService(taskRepo, eventRepo);
const rolloverService = new RolloverService(taskRepo, eventRepo, settingsRepo);
const recurrenceService = new RecurrenceService(recurrenceRepo, taskRepo, eventRepo);

export const TaskProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const receivableAlertInFlight = React.useRef(false);
  const aiReindexTimer = React.useRef<number | null>(null);
  const aiReindexInFlight = React.useRef(false);
  const aiReindexQueued = React.useRef(false);
  const [todayStr, setTodayStr] = useState<string>(getTodayDateString());
  const [selectedDate, setSelectedDate] = useState<string>(getTodayDateString());
  const [tasks, setTasks] = useState<Task[]>([]);
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>(() => localProjectRepository.getProjects());
  const [recurrenceRules, setRecurrenceRules] = useState<RecurrenceRule[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [feedback, setFeedbackState] = useState<FeedbackAction | null>(null);

  const backlogTasks = useMemo(
    () => allTasks.filter((t) => !t.scheduled_date),
    [allTasks]
  );

  const clearFeedback = () => setFeedbackState(null);

  const setFeedback = (message: string, onUndo?: () => Promise<void>, actionLabel?: string) => {
    setFeedbackState({ message, onUndo, actionLabel });
  };

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => {
      setFeedbackState(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const refreshProjects = useCallback(() => {
    setProjects(localProjectRepository.getProjects());
  }, []);

  const refreshRecurrenceRules = useCallback(async () => {
    try {
      const raw = localStorage.getItem('dali_recurrence_rules');
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      setRecurrenceRules(Array.isArray(parsed) ? (parsed as RecurrenceRule[]) : []);
    } catch {
      setRecurrenceRules([]);
    }
  }, []);

  const projectsById = useMemo(() => {
    const map: Record<string, Project> = {};
    for (const proj of projects) {
      map[proj.id] = proj;
    }
    return map;
  }, [projects]);

  const updateSettings = useCallback(async (updates: Partial<AppSettings>): Promise<AppSettings> => {
    const next = await settingsRepo.updateSettings(updates);
    setSettings(next);
    if (updates.launch_on_startup !== undefined) {
      syncAutostartSetting(next.launch_on_startup).catch((err) =>
        console.warn('Başlangıçta çalıştırma ayarı senkronize edilemedi:', err)
      );
    }
    if (updates.global_capture_shortcut !== undefined && isTauri()) {
      invoke('set_global_capture_shortcut', {
        shortcut: next.global_capture_shortcut,
      }).catch((err) => console.warn('Global kısayol güncellenemedi:', err));
    }
    return next;
  }, []);

  // Yerel kayıtlar değişince, kullanıcı otomatik indekslemeyi açtıysa RAG dizinini
  // tek bir gecikmeli işlemde yenile. Mini ve yardımcı pencerelerden çalıştırma.
  useEffect(() => {
    if (!isTauri()) return;
    let active = true;
    let currentLabel = 'main';
    let unlistenClipboard: (() => void) | undefined;
    const scheduleReindex = () => {
      if (!active || currentLabel !== 'main') return;
      if (aiReindexInFlight.current) {
        aiReindexQueued.current = true;
        return;
      }
      if (aiReindexTimer.current !== null) window.clearTimeout(aiReindexTimer.current);
      aiReindexTimer.current = window.setTimeout(async () => {
        aiReindexTimer.current = null;
        if (aiReindexInFlight.current) return;
        const current = await settingsRepo.getSettings();
        if (!active || !current.ai_settings?.enabled || !current.ai_settings.auto_index_enabled) return;
        aiReindexInFlight.current = true;
        try {
          const { reindexDaliData } = await import('../../services/aiKnowledgeService');
          await reindexDaliData(current.ai_settings, () => {});
          window.dispatchEvent(new Event('dali:ai-index-updated'));
        } catch {
          console.warn('Dali veri dizini otomatik güncellenemedi. Ayrıntılar gizlilik için konsola yazılmadı.');
        } finally {
          aiReindexInFlight.current = false;
          if (aiReindexQueued.current) {
            aiReindexQueued.current = false;
            scheduleReindex();
          }
        }
      }, 1800);
    };
    void (async () => {
      try {
        const { getCurrentWebviewWindow } = await import('@tauri-apps/api/webviewWindow');
        currentLabel = getCurrentWebviewWindow().label;
        if (currentLabel !== 'main') return;
        unlistenClipboard = await listen('dali://clipboard-updated', scheduleReindex);
        const unlistenCaptures = await listen('dali://captures-updated', scheduleReindex);
        const previousUnlisten = unlistenClipboard;
        unlistenClipboard = () => { previousUnlisten(); unlistenCaptures(); };
      } catch {
        // Tarayıcı/önizleme ortamında native olaylar bulunmayabilir.
      }
    })();
    const indexedCollections = new Set([
      'dali_tasks', 'dali_projects', 'dali_special_days', 'dali_recurrence_rules',
      'dali_notes_collection', 'dali_habits', 'dali_weekly_routines',
      'dali_focus_session_records', 'dali_clients', 'dali_expenses',
      'dali_one_time_incomes', 'dali_receivables',
      'dali_institution_contents',
      'tasks', 'projects', 'special_days', 'recurrence_rules', 'notes',
      'habits', 'weekly_routines', 'focus_sessions', 'clients', 'expenses',
      'one_time_incomes', 'receivables', 'all',
      'institution_contents',
    ]);
    const onCollectionPersisted = (event: Event) => {
      const storageKey = (event as CustomEvent<{ storageKey?: string }>).detail?.storageKey;
      if (storageKey && indexedCollections.has(storageKey)) scheduleReindex();
    };
    const onExternalDataChanged = (event: Event) => {
      const collection = (event as CustomEvent<{ collection?: string }>).detail?.collection;
      if (!collection || indexedCollections.has(collection)) scheduleReindex();
    };
    window.addEventListener('dali:collection-persisted', onCollectionPersisted);
    window.addEventListener('dali:external-data-changed', onExternalDataChanged);
    window.addEventListener('dali:ai-index-settings-changed', scheduleReindex);
    return () => {
      active = false;
      window.removeEventListener('dali:collection-persisted', onCollectionPersisted);
      window.removeEventListener('dali:external-data-changed', onExternalDataChanged);
      window.removeEventListener('dali:ai-index-settings-changed', scheduleReindex);
      unlistenClipboard?.();
      if (aiReindexTimer.current !== null) window.clearTimeout(aiReindexTimer.current);
    };
  }, []);

  // Görevleri yükleme
  const loadTasksForDate = useCallback(async (date: string) => {
    setIsLoading(true);
    try {
      const currentToday = getTodayDateString();
      // O gün için tekrarlanan kural görevlerini senkronize et
      await recurrenceService.syncRecurringTasksForDate(date, currentToday);

      // Haftanın gününe ait haftalık rutinleri otomatik yükle ve senkronize et
      try {
        const routinesStr = typeof window !== 'undefined' ? localStorage.getItem('dali_weekly_routines') : null;
        if (routinesStr) {
          const routinesList: DayRoutine[] = JSON.parse(routinesStr);
          const d = new Date(date);
          const day = d.getDay();
          const dayNumber = day === 0 ? 7 : day;
          const matchingDay = routinesList.find((r) => r.dayNumber === dayNumber);
          if (matchingDay && matchingDay.tasks.length > 0) {
            const currentExisting = await taskService.getTasksForDate(date);
            const taskEvents = await eventRepo.findAll();
            const existingByRoutineId = new Map(
              currentExisting
                .filter((t) => t.source_routine_id)
                .map((t) => [t.source_routine_id as string, t])
            );
            const existingByTitle = new Map(
              currentExisting.map((t) => [t.title.trim().toLowerCase(), t])
            );
            let routinesModified = false;
            const remainingTasks: RoutineTaskItem[] = [];

            for (const t of matchingDay.tasks) {
              const key = t.title.trim().toLowerCase();
              const existingTask = existingByRoutineId.get(t.id) ?? existingByTitle.get(key);
              const occurrenceIdentity = getOccurrenceIdentity({ source_routine_id: t.id, recurrence_rule_id: null }, date);
              const skipped = occurrenceIdentity
                ? isOccurrenceSkipped(taskEvents, occurrenceIdentity, date)
                : false;
              const nextSubtasks = buildSubtasksFromRoutine(t.subtasks);
              if (!existingTask && !skipped) {
                await taskService.createTask(
                  {
                    title: t.title,
                    scheduled_date: date,
                    reminder_at: t.reminder_at || null,
                    icon: t.icon || null,
                    priority: t.priority || null,
                    subtasks: nextSubtasks,
                    source_routine_id: t.id,
                  },
                  currentToday
                );
              } else if (
                existingTask &&
                nextSubtasks &&
                nextSubtasks.length > 0 &&
                (!existingTask.subtasks || existingTask.subtasks.length === 0)
              ) {
                await taskService.updateTask(
                  existingTask.id,
                  { subtasks: nextSubtasks },
                  currentToday
                );
              }

              // Tek seferlik rutinler günü gelip aktarıldıktan sonra şablondan silinir
              if (t.repeatWeekly === false) {
                routinesModified = true;
              } else {
                remainingTasks.push(t);
              }
            }

            if (routinesModified) {
              const nextRoutines = routinesList.map((r) =>
                r.dayNumber === dayNumber ? { ...r, tasks: remainingTasks } : r
              );
              persistCollection('dali_weekly_routines', nextRoutines);
            }
          }
        }
      } catch (routErr) {
        console.error('Haftalık rutin senkronizasyon hatası:', routErr);
      }

      // Ayın gününe ait aylık rutinleri otomatik yükle ve senkronize et
      try {
        const monthlyStr = typeof window !== 'undefined' ? localStorage.getItem('dali_monthly_routines') : null;
        if (monthlyStr) {
          const monthlyList: MonthlyRoutineItem[] = JSON.parse(monthlyStr);
          const taskEvents = await eventRepo.findAll();
          const matchingMonthly = monthlyList.filter((m) => doesMonthlyRoutineMatchDate(m, date));
          if (matchingMonthly.length > 0) {
            const currentExisting = await taskService.getTasksForDate(date);
            const existingByRoutineId = new Map(
              currentExisting
                .filter((t) => t.source_routine_id)
                .map((t) => [t.source_routine_id as string, t])
            );
            const existingByTitle = new Map(
              currentExisting.map((t) => [t.title.trim().toLowerCase(), t])
            );
            let monthlyModified = false;
            const remainingMonthly: MonthlyRoutineItem[] = [];

            for (const m of monthlyList) {
              if (!doesMonthlyRoutineMatchDate(m, date)) {
                remainingMonthly.push(m);
                continue;
              }
              const key = m.title.trim().toLowerCase();
              const existingTask = existingByRoutineId.get(m.id) ?? existingByTitle.get(key);
              const occurrenceIdentity = getOccurrenceIdentity({ source_routine_id: m.id, recurrence_rule_id: null }, date);
              const skipped = occurrenceIdentity
                ? isOccurrenceSkipped(taskEvents, occurrenceIdentity, date)
                : false;
              const nextSubtasks = buildSubtasksFromRoutine(m.subtasks);
              if (!existingTask && !skipped) {
                await taskService.createTask(
                  {
                    title: m.title,
                    scheduled_date: date,
                    reminder_at: m.reminder_at || null,
                    icon: m.icon || null,
                    priority: m.priority || null,
                    subtasks: nextSubtasks,
                    source_routine_id: m.id,
                  },
                  currentToday
                );
              } else if (
                existingTask &&
                nextSubtasks &&
                nextSubtasks.length > 0 &&
                (!existingTask.subtasks || existingTask.subtasks.length === 0)
              ) {
                await taskService.updateTask(
                  existingTask.id,
                  { subtasks: nextSubtasks },
                  currentToday
                );
              }
              if (m.repeatMonthly === false) {
                monthlyModified = true;
              } else {
                remainingMonthly.push(m);
              }
            }

            if (monthlyModified) {
              persistCollection('dali_monthly_routines', remainingMonthly);
              window.dispatchEvent(new CustomEvent('dali:monthly-routines-changed'));
            }
          }
        }
      } catch (mErr) {
        console.error('Aylık rutin senkronizasyon hatası:', mErr);
      }

      const [data, fullList] = await Promise.all([
        taskService.getTasksForDate(date),
        taskRepo.findAll(),
      ]);
      setTasks(data);
      setAllTasks(fullList);
      await refreshRecurrenceRules();
    } catch (err: any) {
      setFeedback(err.message || 'Görevler yüklenemedi.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Başlangıç: Ayarlar, aktarım kontrolü ve bugünü yükleme
  useEffect(() => {
    const init = async () => {
      const currentToday = getTodayDateString();
      setTodayStr(currentToday);
      setSelectedDate(currentToday);

      const loadedSettings = await settingsRepo.getSettings();
      setSettings(loadedSettings);

      try {
        const now = new Date();
        const [rollH = 0, rollM = 0] = (loadedSettings.rollover_time || '00:00').split(':').map(Number);
        const rolloverThresholdReached =
          now.getHours() > rollH || (now.getHours() === rollH && now.getMinutes() >= rollM);

        if (rolloverThresholdReached) {
          const rolloverRes = await rolloverService.processDailyRollover(currentToday);
          if (rolloverRes.rolledOverCount > 0) {
            setFeedback(`${rolloverRes.rolledOverCount} açık görev bugüne aktarıldı.`);
          }
        }
      } catch (e) {
        console.error('Aktarım hatası:', e);
      }

      await loadTasksForDate(currentToday);
    };

    init();
  }, [loadTasksForDate]);

  const snoozeReminderRef = React.useRef<(id: string, minutes?: number) => Promise<void>>();
  const feedbackFnRef = React.useRef<
    (msg: string, onUndo?: () => Promise<void>, actionLabel?: string) => void
  >();

  // Masaüstü bildirim iznini otomatik kontrol et ve özel gün bildirimlerini gönder
  useEffect(() => {
    if (!isTauri() || !settings.notifications_enabled) return;
    void NotificationService.ensurePermission();
  }, [settings.notifications_enabled]);

  // Hatırlatıcı, özel gün bildirimi ve gün dönümü kontrol aralığı
  useEffect(() => {
    const checkRemindersAndSpecialDays = async () => {
      if (isTauri()) {
        try {
          const { getCurrentWebviewWindow } = await import('@tauri-apps/api/webviewWindow');
          if (getCurrentWebviewWindow().label !== 'main') return;
        } catch {
          // Continue with the standard notification path if the window API is unavailable.
        }
      }
      const liveToday = getTodayDateString();
      if (liveToday !== todayStr) {
        setTodayStr(liveToday);
      }

      const currentSettings = await settingsRepo.getSettings();
      if (!currentSettings.notifications_enabled) return;
      if (ReminderService.isQuietHours(currentSettings)) return;

      const currentTasks = await taskService.getTasksForDate(liveToday);
      const dueTasks = ReminderService.getDueTasks(currentTasks, currentSettings, liveToday);

      for (const dueTask of dueTasks) {
        await ReminderService.sendNotification(dueTask);
        feedbackFnRef.current?.(
          `Hatırlatıcı: ${dueTask.title}`,
          async () => {
            await snoozeReminderRef.current?.(dueTask.id, 15);
          },
          '15 dk Ertele'
        );
      }

      if (currentSettings.ai_proactive_receivables_enabled && !receivableAlertInFlight.current) {
        receivableAlertInFlight.current = true;
        try {
        const storageKey = 'dali_ai_receivable_alerts_sent_v1';
        let sentKeys = new Set<string>();
        try {
          const stored: unknown = JSON.parse(localStorage.getItem(storageKey) || '[]');
          if (Array.isArray(stored)) sentKeys = new Set(stored.filter((item): item is string => typeof item === 'string'));
        } catch {
          sentKeys = new Set();
        }
        const overdue = localClientRepository.getOverdueAlerts(liveToday)
          .filter((alert) => !sentKeys.has(`${alert.client_id}:${alert.month_str}`));
        if (overdue.length > 0) {
          const lines = overdue.slice(0, 4).map((alert) => {
            if (alert.amount_unknown) return `• ${alert.client_name} · ${alert.month_name}: ödeme aralığı geçti, tutar henüz belli değil.`;
            const amount = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: alert.currency }).format(alert.remaining_amount);
            return `• ${alert.client_name} · ${alert.month_name}: ${amount} kaldı (${alert.days_overdue} gün gecikme).`;
          });
          if (overdue.length > 4) lines.push(`• ${overdue.length - 4} başka geciken tahsilat daha var.`);
          const sent = await NotificationService.sendNotification(
            `Dali · Geciken tahsilat${overdue.length > 1 ? ` (${overdue.length})` : ''}`,
            lines.join('\n')
          );
          if (sent) {
            overdue.forEach((alert) => sentKeys.add(`${alert.client_id}:${alert.month_str}`));
            localStorage.setItem(storageKey, JSON.stringify(Array.from(sentKeys)));
          }
        }
        } catch {
          // Storage failures must not break task and special-day reminders.
        } finally {
          receivableAlertInFlight.current = false;
        }
      }

      // Özel günler Windows bildirimi (günde 1 kez, bugünkü ve 1-2 gün kalanlar)
      try {
        const storageKey = `dali_sd_notified_${liveToday}`;
        const rawSent = localStorage.getItem(storageKey);
        const sentIds = new Set<string>(rawSent ? JSON.parse(rawSent) : []);
        const alerts = getAlertSpecialDays(localSpecialDayRepository.getSpecialDays(), liveToday);
        let updatedSent = false;
        for (const sd of alerts) {
          if (sentIds.has(sd.item.id)) continue;
          const catLabel =
            SPECIAL_DAY_CATEGORIES[sd.item.category]?.label || 'Özel Gün';
          const title =
            sd.daysUntil === 0
              ? `Bugün Özel Gün: ${sd.item.title}`
              : `Yaklaşan Özel Gün (${sd.daysUntil} gün): ${sd.item.title}`;
          const body =
            sd.daysUntil === 0
              ? `${catLabel}${sd.yearsCount ? ` · ${sd.yearsCount}. Yıl` : ''} — Kutlama günü geldi!`
              : `${sd.displayDateLabel} tarihinde (${catLabel}).`;
          const sent = await NotificationService.sendNotification(title, body);
          if (sent) {
            sentIds.add(sd.item.id);
            updatedSent = true;
          }
        }
        if (updatedSent) {
          localStorage.setItem(storageKey, JSON.stringify(Array.from(sentIds)));
        }
      } catch {
        // ignore storage errors
      }
    };

    void checkRemindersAndSpecialDays();
    const interval = setInterval(() => {
      void checkRemindersAndSpecialDays();
    }, 20000);

    return () => clearInterval(interval);
  }, [todayStr]);

  useEffect(() => {
    const onLocalSync = () => {
      settingsRepo.getSettings().then(setSettings);
    };
    window.addEventListener('dali:storage-synced', onLocalSync);
    return () => window.removeEventListener('dali:storage-synced', onLocalSync);
  }, []);

  // Seçili tarih değişince yükle
  useEffect(() => {
    loadTasksForDate(selectedDate);
  }, [selectedDate, loadTasksForDate]);

  // Dış pencereden (widget / hızlı ekle / tray) gelen veri değişikliklerini dinle
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    subscribeToExternalDataChanges((collection) => {
      refreshProjects();
      loadTasksForDate(selectedDate);
      settingsRepo.getSettings().then(setSettings);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('dali:storage-synced'));
        window.dispatchEvent(new CustomEvent('dali:external-data-changed', { detail: { collection } }));
      }
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, [loadTasksForDate, refreshProjects, selectedDate]);

  // Sistem tepsisi durum güncellemesi
  useEffect(() => {
    if (!isTauri()) return;
    const todayTasks = allTasks.filter((t) => t.scheduled_date === todayStr);
    const pendingCount = todayTasks.filter((t) => t.status !== 'completed').length;
    const completedCount = todayTasks.filter((t) => t.status === 'completed').length;

    invoke('update_tray_status', {
      pendingCount,
      completedCount,
    }).catch(() => {});
  }, [allTasks, todayStr]);

  const isReadOnly = isPastDate(selectedDate, todayStr);

  const addTaskWithResult = async (dto: AddTaskInput) => {
    try {
      const targetDate = dto.scheduled_date === undefined ? selectedDate : dto.scheduled_date;
      let createdTaskId: string | undefined;
      if (dto.recurrence_frequency && targetDate !== null) {
        await recurrenceService.createRule(
          {
            title: dto.title,
            frequency: dto.recurrence_frequency,
            interval: dto.recurrence_interval,
            weekdays: dto.recurrence_weekdays,
            month_day: dto.recurrence_month_day,
            end_date: dto.recurrence_end_date,
            start_date: targetDate,
            reminder_at: dto.reminder_at || null,
            remind_before_minutes: dto.remind_before_minutes ?? null,
            project_id: dto.project_id ?? null,
            priority: dto.priority ?? null,
            icon: dto.icon ?? null,
            estimated_minutes: dto.estimated_minutes ?? null,
          },
          todayStr
        );
      } else {
        const createdTask = await taskService.createTask(
          {
            ...dto,
            scheduled_date: targetDate,
          },
          todayStr
        );
        createdTaskId = createdTask.id;
      }
      await loadTasksForDate(selectedDate);
      void notifyMascot('task_created');
      return createdTaskId;
    } catch (err: any) {
      const msg = err.message.includes('Past days are read-only')
        ? 'Geçmiş günler salt okunurdur. Görev eklenemez.'
        : err.message;
      setFeedback(msg);
      throw err;
    }
  };

  const addTask = async (dto: AddTaskInput): Promise<void> => {
    await addTaskWithResult(dto);
  };

  const createRecurringTaskWithResult = async (dto: AddTaskInput & { recurrence_frequency: NonNullable<AddTaskInput['recurrence_frequency']> }) => {
    const targetDate = dto.scheduled_date === undefined ? selectedDate : dto.scheduled_date;
    if (!targetDate) throw new Error('Tekrarlanan görev için başlangıç tarihi gerekli.');
    try {
      const { rule, initialTask } = await recurrenceService.createRule({
        title: dto.title,
        frequency: dto.recurrence_frequency,
        interval: dto.recurrence_interval,
        weekdays: dto.recurrence_weekdays,
        month_day: dto.recurrence_month_day,
        end_date: dto.recurrence_end_date,
        start_date: targetDate,
        reminder_at: dto.reminder_at || null,
        remind_before_minutes: dto.remind_before_minutes ?? null,
        project_id: dto.project_id ?? null,
        priority: dto.priority ?? null,
        icon: dto.icon ?? null,
        estimated_minutes: dto.estimated_minutes ?? null,
      }, todayStr);
      await loadTasksForDate(selectedDate);
      await refreshRecurrenceRules();
      return { ruleId: rule.id, taskId: initialTask?.id };
    } catch (err: any) {
      const msg = err.message.includes('Past days are read-only') ? 'Geçmiş günlere tekrarlanan görev eklenemez.' : err.message;
      setFeedback(msg);
      throw err;
    }
  };

  const toggleTask = async (id: string) => {
    try {
      const existing = await taskRepo.findById(id);
      const willComplete = existing ? existing.status !== 'completed' : false;
      await taskService.toggleTaskStatus(id, todayStr);
      await loadTasksForDate(selectedDate);
      if (willComplete) {
        void notifyMascot('task_completed');
      }
    } catch (err: any) {
      const msg = err.message.includes('Past days are read-only')
        ? 'Geçmiş günler salt okunurdur. Durum değiştirilemez.'
        : err.message;
      setFeedback(msg);
      throw err;
    }
  };

  const updateTask = async (id: string, updates: UpdateTaskDTO) => {
    try {
      const task = await taskRepo.findById(id);
      if (!task) return;

      let nextRuleId = task.recurrence_rule_id;
      if (updates.recurrence_frequency !== undefined) {
        if (!updates.recurrence_frequency) {
          if (task.recurrence_rule_id) {
            await recurrenceRepo.delete(task.recurrence_rule_id);
            nextRuleId = null;
          }
        } else {
          if (task.recurrence_rule_id) {
            await recurrenceRepo.update(task.recurrence_rule_id, {
              frequency: updates.recurrence_frequency,
              title: updates.title || task.title,
            });
          } else {
            const { rule } = await recurrenceService.createRule(
              {
                title: updates.title || task.title,
                frequency: updates.recurrence_frequency,
                start_date: task.scheduled_date || todayStr,
              },
              todayStr
            );
            nextRuleId = rule.id;
          }
        }
      }

      const cleanUpdates: Partial<Task> = {};
      if (updates.title !== undefined) cleanUpdates.title = updates.title;
      if (updates.notes !== undefined) cleanUpdates.notes = updates.notes;
      if (updates.scheduled_date !== undefined) cleanUpdates.scheduled_date = updates.scheduled_date;
      if (updates.reminder_at !== undefined) {
        cleanUpdates.reminder_at = updates.reminder_at;
        ReminderService.clearTaskSentCache(id);
      }
      if (updates.remind_before_minutes !== undefined) {
        cleanUpdates.remind_before_minutes = updates.remind_before_minutes;
        ReminderService.clearTaskSentCache(id);
      }
      if (updates.sort_order !== undefined) cleanUpdates.sort_order = updates.sort_order;
      if (updates.icon !== undefined) cleanUpdates.icon = updates.icon;
      if (updates.priority !== undefined) cleanUpdates.priority = updates.priority;
      if (updates.subtasks !== undefined) cleanUpdates.subtasks = updates.subtasks;
      if (updates.project_id !== undefined) cleanUpdates.project_id = updates.project_id;
      if (updates.estimated_minutes !== undefined) cleanUpdates.estimated_minutes = updates.estimated_minutes;
      if (updates.actual_minutes !== undefined) cleanUpdates.actual_minutes = updates.actual_minutes;
      if (updates.board_stage !== undefined) cleanUpdates.board_stage = updates.board_stage;

      await taskService.updateTask(id, cleanUpdates, todayStr);

      if (nextRuleId !== task.recurrence_rule_id) {
        await taskRepo.update(id, { recurrence_rule_id: nextRuleId });
      }

      await loadTasksForDate(selectedDate);
    } catch (err: any) {
      const msg = err?.message?.includes('Past days are read-only')
        ? 'Geçmiş günlere ait görevler güncellenemez.'
        : err.message;
      setFeedback(msg);
      throw err;
    }
  };

  const deleteTask = async (id: string) => {
    try {
      const taskToDelete = await taskRepo.findById(id);
      if (!taskToDelete) return;

      const deletedTitle = taskToDelete.title || 'Görev';
      await taskService.deleteTask(id, todayStr);
      await loadTasksForDate(selectedDate);

      // Geri Al (Undo) desteği
      setFeedback(`"${deletedTitle}" silindi.`, async () => {
        await taskRepo.create({
          id: taskToDelete.id,
          title: deletedTitle,
          notes: taskToDelete.notes,
          scheduled_date: taskToDelete.scheduled_date,
          reminder_at: taskToDelete.reminder_at,
          remind_before_minutes: taskToDelete.remind_before_minutes,
          recurrence_rule_id: taskToDelete.recurrence_rule_id,
          source_routine_id: taskToDelete.source_routine_id,
          sort_order: taskToDelete.sort_order,
          created_at: taskToDelete.created_at,
          updated_at: new Date().toISOString(),
          icon: taskToDelete.icon,
          priority: taskToDelete.priority,
          subtasks: taskToDelete.subtasks,
          project_id: taskToDelete.project_id,
          estimated_minutes: taskToDelete.estimated_minutes,
          board_stage: taskToDelete.board_stage,
        });
        const taskEvents = await eventRepo.findByTaskId(taskToDelete.id);
        const deletedOccurrence = readOccurrenceMetadata(taskEvents[taskEvents.length - 1]?.metadata ?? null);
        await eventRepo.create({
          id: crypto.randomUUID(),
          task_id: taskToDelete.id,
          event_type: 'created',
          from_date: null,
          to_date: taskToDelete.scheduled_date,
          created_at: new Date().toISOString(),
          metadata: buildOccurrenceMetadata(
            deletedOccurrence?.occurrence_identity ?? getOccurrenceIdentity(taskToDelete, taskToDelete.scheduled_date),
            deletedOccurrence?.occurrence_origin_date ?? taskToDelete.scheduled_date,
            'created'
          ),
        });
        if (taskToDelete.status === 'completed' || (taskToDelete.actual_minutes || 0) > 0) {
          await taskRepo.update(taskToDelete.id, {
            status: taskToDelete.status,
            completed_at: taskToDelete.completed_at,
            actual_minutes: taskToDelete.actual_minutes,
          });
        }
        await loadTasksForDate(selectedDate);
        setFeedback('İşlem geri alındı.');
      });
    } catch (err: any) {
      const msg = err?.message?.includes('Past days are read-only')
        ? 'Geçmiş günlere ait görevler silinemez.'
        : err.message;
      setFeedback(msg);
      throw err;
    }
  };

  const moveTaskToDate = async (id: string, targetDate: string | null) => {
    try {
      const task = await taskRepo.findById(id);
      if (!task) return;

      const originalDate = task.scheduled_date;
      await taskService.moveTask(id, targetDate, todayStr);
      await loadTasksForDate(selectedDate);

      const label = targetDate
        ? `"${task.title}" ${targetDate} tarihine taşındı.`
        : `"${task.title}" Bekleme Havuzuna alındı.`;

      setFeedback(label, async () => {
        await taskService.moveTask(id, originalDate, todayStr);
        await loadTasksForDate(selectedDate);
        setFeedback('Tarih değişikliği geri alındı.');
      });
    } catch (err: any) {
      const msg = err?.message?.includes('past date')
        ? 'Görev geçmiş bir tarihe taşınamaz.'
        : err?.message?.includes('Past days are read-only')
        ? 'Geçmiş günlere ait görevler taşınamaz.'
        : err.message;
      setFeedback(msg);
      throw err;
    }
  };

  const snoozeTaskToTomorrow = async (id: string) => {
    try {
      const task = await taskRepo.findById(id);
      if (!task) return;

      const baseDate = task.scheduled_date || todayStr;
      const tomorrow = format(addDays(parseISO(baseDate), 1), 'yyyy-MM-dd');
      const originalDate = task.scheduled_date;

      await taskService.moveTask(id, tomorrow, todayStr);
      await loadTasksForDate(selectedDate);

      // Geri Al (Undo) desteği
      setFeedback(`"${task.title}" yarına ertelendi.`, async () => {
        await taskService.moveTask(id, originalDate, todayStr);
        await loadTasksForDate(selectedDate);
        setFeedback('Erteleme geri alındı.');
      });
    } catch (err: any) {
      setFeedback(err.message);
      throw err;
    }
  };

  const snoozeTaskReminder = async (id: string, minutes: number = 15) => {
    const newTime = ReminderService.computeSnoozedReminderTime(minutes);
    ReminderService.clearTaskSentCache(id);
    await taskService.updateTask(id, { reminder_at: newTime }, todayStr);
    await loadTasksForDate(selectedDate);
    setFeedback(`Hatırlatıcı ${newTime} saatine (${minutes} dk) ertelendi.`);
  };

  snoozeReminderRef.current = snoozeTaskReminder;
  feedbackFnRef.current = setFeedback;

  const bulkCompleteTasks = async (ids: string[]) => {
    await taskService.bulkComplete(ids, todayStr);
    await loadTasksForDate(selectedDate);
    setFeedback(`${ids.length} görev tamamlandı.`);
  };

  const bulkMoveTasksToDate = async (ids: string[], targetDate: string | null) => {
    await taskService.bulkMoveToDate(ids, targetDate, todayStr);
    await loadTasksForDate(selectedDate);
    setFeedback(
      targetDate
        ? `${ids.length} görev ${targetDate} tarihine taşındı.`
        : `${ids.length} görev Bekleme Havuzuna alındı.`
    );
  };

  const bulkDeleteTasks = async (ids: string[]) => {
    await taskService.bulkDelete(ids, todayStr);
    await loadTasksForDate(selectedDate);
    setFeedback(`${ids.length} görev silindi.`);
  };

  const updateRecurrenceRule = async (id: string, updates: Partial<RecurrenceRule>) => {
    await recurrenceRepo.update(id, updates);
    await loadTasksForDate(selectedDate);
  };

  const deleteRecurrenceRule = async (id: string) => {
    await recurrenceRepo.delete(id);
    await refreshRecurrenceRules();
  };

  const reorderTasks = async (orderedTaskIds: string[]) => {
    try {
      await taskService.reorderTasks(orderedTaskIds, selectedDate, todayStr);
      await loadTasksForDate(selectedDate);
    } catch (err: any) {
      setFeedback(err.message);
      throw err;
    }
  };

  const refreshTasks = useCallback(async () => {
    await loadTasksForDate(selectedDate);
  }, [loadTasksForDate, selectedDate]);

  const readJsonArray = (key: string) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  };

  const exportData = async (options: { includeSecrets?: boolean } = {}): Promise<string> => {
    const rawSettings = localStorage.getItem('dali_settings') || '{}';
    const { aiBackupService } = await import('../../services/aiConversationService');
    const aiAssistant = await aiBackupService.exportState();
    const exportedSettings = JSON.parse(rawSettings);
    if (!options.includeSecrets && exportedSettings && typeof exportedSettings === 'object') {
      delete exportedSettings.pin_hash;
      if (exportedSettings.ai_settings && typeof exportedSettings.ai_settings === 'object') {
        delete exportedSettings.ai_settings.api_key;
      }
    }

    const backup = {
      version: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.10.2',
      exported_at: new Date().toISOString(),
      tasks: readJsonArray('dali_tasks'),
      events: readJsonArray('dali_task_events'),
      settings: exportedSettings,
      clients: readJsonArray('dali_clients'),
      institution_contents: readJsonArray('dali_institution_contents'),
      projects: readJsonArray('dali_projects'),
      expenses: readJsonArray('dali_expenses'),
      incomes: readJsonArray('dali_one_time_incomes'),
      notes: readJsonArray('dali_notes_collection'),
      habits: readJsonArray('dali_habits'),
      routines: readJsonArray('dali_weekly_routines'),
      recurrence_rules: readJsonArray('dali_recurrence_rules'),
      focus_sessions: readJsonArray('dali_focus_session_records'),
      special_days: readJsonArray('dali_special_days'),
      ai_assistant: aiAssistant,
    };

    return JSON.stringify(backup, null, 2);
  };

  const importData = async (jsonStr: string): Promise<void> => {
    try {
      const parsed = JSON.parse(jsonStr);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Yedek biçimi geçersiz.');
      }
      const { aiBackupService } = await import('../../services/aiConversationService');
      const importedSettings = parsed.settings && typeof parsed.settings === 'object'
        ? {
            ...settings,
            ...parsed.settings,
            ai_settings: { ...settings.ai_settings, ...(parsed.settings.ai_settings || {}) },
          }
        : settings;
      const memoryIndexReady = await aiBackupService.importState(
        parsed.ai_assistant ?? {},
        importedSettings.ai_settings
      );
      const arrayMap: Record<string, string> = {
        tasks: 'dali_tasks',
        events: 'dali_task_events',
        clients: 'dali_clients',
        institution_contents: 'dali_institution_contents',
        projects: 'dali_projects',
        expenses: 'dali_expenses',
        incomes: 'dali_one_time_incomes',
        notes: 'dali_notes_collection',
        habits: 'dali_habits',
        routines: 'dali_weekly_routines',
        recurrence_rules: 'dali_recurrence_rules',
        focus_sessions: 'dali_focus_session_records',
        special_days: 'dali_special_days',
      };

      for (const [field, storageKey] of Object.entries(arrayMap)) {
        if (Array.isArray(parsed[field])) {
          persistCollection(storageKey as any, parsed[field]);
        }
      }

      if (parsed.settings && typeof parsed.settings === 'object') {
        const nextSettings = await settingsRepo.updateSettings(parsed.settings);
        setSettings(nextSettings);
      }

      refreshProjects();
      await loadTasksForDate(selectedDate);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('dali:storage-synced'));
        window.dispatchEvent(new CustomEvent('dali:ai-storage-restored'));
      }
      setFeedback(memoryIndexReady
        ? 'Yedek geri yüklendi. Hafıza araması hazır; uygulama kayıtları için Dali veri dizinini yenile.'
        : 'Yedek geri yüklendi. AI hafızası kaydedildi; yerel model çalışınca hafıza ve Dali veri dizinlerini yenile.');
    } catch {
      setFeedback('Geçersiz yedek dosyası.');
    }
  };

  return (
    <TaskContext.Provider
      value={{
        todayStr,
        selectedDate,
        setSelectedDate,
        tasks,
        allTasks,
        backlogTasks,
        projects,
        projectsById,
        refreshProjects,
        recurrenceRules,
        refreshRecurrenceRules,
        updateRecurrenceRule,
        deleteRecurrenceRule,
        settings,
        updateSettings,
        isLoading,
        isReadOnly,
        feedback,
        clearFeedback,
        setFeedback,
        addTask,
        addTaskWithResult,
        createRecurringTaskWithResult,
        toggleTask,
        updateTask,
        deleteTask,
        moveTaskToDate,
        snoozeTaskToTomorrow,
        snoozeTaskReminder,
        bulkCompleteTasks,
        bulkMoveTasksToDate,
        bulkDeleteTasks,
        reorderTasks,
        refreshTasks,
        exportData,
        importData,
      }}
    >
      {children}
    </TaskContext.Provider>
  );
};

export const useTasks = (): TaskContextType => {
  const context = useContext(TaskContext);
  if (!context) {
    throw new Error('useTasks must be used within a TaskProvider');
  }
  return context;
};
