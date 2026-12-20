import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { emit, listen } from '@tauri-apps/api/event';
import { isTauri } from '@tauri-apps/api/core';
import { FocusMode, FocusSession } from '../../types/focus';
import { Task } from '../../types/task';
import { localFocusRepository } from '../../repositories/localFocusRepository';
import { NotificationService } from '../../services/notificationService';
import { notifyMascot } from '../../services/mascotBridge';
import { ambientSound } from '../../services/ambientSoundService';
import { useTasks } from './TaskProvider';

export type SoundMode = 'off' | 'rain' | 'waves';

interface FocusContextValue {
  mode: FocusMode;
  durationMinutes: number;
  timeLeft: number;
  totalSeconds: number;
  isRunning: boolean;
  selectedTaskId: string | null;
  selectedProjectId: string | null;
  billable: boolean;
  clientId: string | null;
  soundMode: SoundMode;
  sessions: FocusSession[];
  focusSessionCount: number;
  totalFocusMinutes: number;
  setMode: (mode: FocusMode) => void;
  setDurationMinutes: (minutes: number) => void;
  setSelectedTaskId: (taskId: string | null) => void;
  setSelectedProjectId: (projectId: string | null) => void;
  setBillable: (billable: boolean) => void;
  setClientId: (clientId: string | null) => void;
  setSoundMode: (sound: SoundMode) => void;
  togglePlay: () => void;
  start: () => void;
  pause: () => void;
  reset: () => void;
  startTaskFocus: (task: Task, minutes?: number) => void;
  completeCurrentSessionNow: () => Promise<void>;
  refreshSessions: () => void;
}

const FocusContext = createContext<FocusContextValue | undefined>(undefined);

const DEFAULT_MINUTES_BY_MODE: Record<FocusMode, number> = {
  focus: 25,
  short_break: 5,
  long_break: 15,
};

export const FocusProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { allTasks, updateTask } = useTasks();

  const [mode, setModeState] = useState<FocusMode>('focus');
  const [durationMinutes, setDurationMinutesState] = useState<number>(25);
  const [timeLeft, setTimeLeft] = useState<number>(25 * 60);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [billable, setBillable] = useState<boolean>(false);
  const [clientId, setClientId] = useState<string | null>(null);
  const [soundMode, setSoundModeState] = useState<SoundMode>('off');
  const [sessions, setSessions] = useState<FocusSession[]>(() => localFocusRepository.getSessions());

  const startedAtRef = useRef<string | null>(null);
  const completingRef = useRef<boolean>(false);

  const refreshSessions = useCallback(() => {
    setSessions(localFocusRepository.getSessions());
  }, []);

  useEffect(() => {
    const syncHandler = () => refreshSessions();
    window.addEventListener('dali:storage-synced', syncHandler);
    return () => window.removeEventListener('dali:storage-synced', syncHandler);
  }, [refreshSessions]);

  const totalSeconds = Math.max(60, durationMinutes * 60);

  const finalizeSession = useCallback(async () => {
    if (completingRef.current) return;
    completingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const linkedTask = selectedTaskId ? allTasks.find((t) => t.id === selectedTaskId) : undefined;
      const effectiveProjectId = selectedProjectId || linkedTask?.project_id || null;

      localFocusRepository.addSession({
        task_id: selectedTaskId,
        project_id: effectiveProjectId,
        client_id: clientId,
        mode,
        duration_minutes: durationMinutes,
        started_at: startedAtRef.current || nowIso,
        completed_at: nowIso,
        billable: mode === 'focus' ? billable : false,
      });

      if (mode === 'focus' && linkedTask) {
        try {
          await updateTask(linkedTask.id, {
            actual_minutes: (linkedTask.actual_minutes || 0) + durationMinutes,
          });
        } catch {
          // Past read-only tasks won't block session persistence
        }
      }

      refreshSessions();
      startedAtRef.current = null;

      if (mode === 'focus') {
        void notifyMascot('focus_completed');
        await NotificationService.sendNotification(
          'Dali Odak Sayacı',
          `Tebrikler! ${durationMinutes} dakikalık odak seansını tamamladın.`
        );
      } else {
        await NotificationService.sendNotification(
          'Dali Mola Sayacı',
          'Mola tamamlandı! Yeni seansa hazır mısın?'
        );
      }
    } finally {
      completingRef.current = false;
    }
  }, [allTasks, billable, clientId, durationMinutes, mode, refreshSessions, selectedProjectId, selectedTaskId, updateTask]);

  const finalizeRef = useRef(finalizeSession);
  useEffect(() => {
    finalizeRef.current = finalizeSession;
  }, [finalizeSession]);

  useEffect(() => {
    if (!isRunning) return;
    if (!startedAtRef.current) {
      startedAtRef.current = new Date().toISOString();
      if (mode === 'focus') {
        void notifyMascot('focus_started');
      }
    }
    const deadlineMs = Date.now() + timeLeft * 1000;

    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining <= 0) {
        clearInterval(timer);
        setIsRunning(false);
        void finalizeRef.current();
      }
    }, 500);

    return () => clearInterval(timer);
  }, [isRunning]);

  // Broadcast live timer tick across multi-window widget/main instances only when active or altered
  useEffect(() => {
    if (!isTauri()) return;
    if (!isRunning && timeLeft === durationMinutes * 60) return;
    emit('dali://focus-tick', {
      isRunning,
      timeLeft,
      mode,
      durationMinutes,
    }).catch(() => {});
  }, [isRunning, timeLeft, mode, durationMinutes]);

  useEffect(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;
    listen<{ isRunning: boolean; timeLeft: number; mode: FocusMode; durationMinutes: number }>(
      'dali://focus-tick',
      () => {
        // Other windows can observe tick events via local listeners if needed
      }
    ).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const setMode = useCallback((nextMode: FocusMode) => {
    setModeState(nextMode);
    setIsRunning(false);
    const defaultMin = DEFAULT_MINUTES_BY_MODE[nextMode];
    setDurationMinutesState(defaultMin);
    setTimeLeft(defaultMin * 60);
    startedAtRef.current = null;
  }, []);

  const setDurationMinutes = useCallback((minutes: number) => {
    const clean = Math.max(1, Math.min(180, Math.round(minutes)));
    setDurationMinutesState(clean);
    setIsRunning(false);
    setTimeLeft(clean * 60);
    startedAtRef.current = null;
  }, []);

  const setSoundMode = useCallback((next: SoundMode) => {
    setSoundModeState(next);
    if (next === 'rain') {
      ambientSound.playRain();
    } else if (next === 'waves') {
      ambientSound.playWaves();
    } else {
      ambientSound.stop();
    }
  }, []);

  const start = useCallback(() => {
    if (timeLeft <= 0) {
      setTimeLeft(durationMinutes * 60);
    }
    if (!startedAtRef.current) {
      startedAtRef.current = new Date().toISOString();
      if (mode === 'focus') {
        void notifyMascot('focus_started');
      }
    }
    setIsRunning(true);
  }, [durationMinutes, timeLeft]);

  const pause = useCallback(() => {
    setIsRunning(false);
  }, []);

  const togglePlay = useCallback(() => {
    if (isRunning) {
      pause();
    } else {
      start();
    }
  }, [isRunning, pause, start]);

  const reset = useCallback(() => {
    setIsRunning(false);
    setTimeLeft(durationMinutes * 60);
    startedAtRef.current = null;
  }, [durationMinutes]);

  const startTaskFocus = useCallback((task: Task, minutes?: number) => {
    setModeState('focus');
    const dur = minutes || task.estimated_minutes || 25;
    setDurationMinutesState(dur);
    setTimeLeft(dur * 60);
    setSelectedTaskId(task.id);
    setSelectedProjectId(task.project_id || null);
    startedAtRef.current = new Date().toISOString();
    setIsRunning(true);
  }, []);

  const completeCurrentSessionNow = useCallback(async () => {
    setIsRunning(false);
    await finalizeSession();
    setTimeLeft(0);
  }, [finalizeSession]);

  const focusSessions = sessions.filter((s) => s.mode === 'focus');
  const focusSessionCount = focusSessions.length;
  const totalFocusMinutes = focusSessions.reduce((sum, s) => sum + (s.duration_minutes || 0), 0);

  return (
    <FocusContext.Provider
      value={{
        mode,
        durationMinutes,
        timeLeft,
        totalSeconds,
        isRunning,
        selectedTaskId,
        selectedProjectId,
        billable,
        clientId,
        soundMode,
        sessions,
        focusSessionCount,
        totalFocusMinutes,
        setMode,
        setDurationMinutes,
        setSelectedTaskId,
        setSelectedProjectId,
        setBillable,
        setClientId,
        setSoundMode,
        togglePlay,
        start,
        pause,
        reset,
        startTaskFocus,
        completeCurrentSessionNow,
        refreshSessions,
      }}
    >
      {children}
    </FocusContext.Provider>
  );
};

export const useFocus = (): FocusContextValue => {
  const ctx = useContext(FocusContext);
  if (!ctx) {
    throw new Error('useFocus must be used within a FocusProvider');
  }
  return ctx;
};
