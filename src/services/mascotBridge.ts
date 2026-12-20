import { invoke, isTauri } from '@tauri-apps/api/core';
import { emitTo, listen } from '@tauri-apps/api/event';
import type { MascotOutfit } from '../features/mascot/mascotEngine';

export type MascotEventType =
  | 'task_creating'
  | 'task_created'
  | 'task_completed'
  | 'focus_started'
  | 'focus_completed'
  | 'password_focus'
  | 'password_blur'
  | 'test_celebrate'
  | 'test_paint'
  | 'test_excited'
  | 'test_pet'
  | 'test_jump'
  | 'test_climb'
  | 'test_coffee'
  | 'test_music'
  | 'test_reading'
  | 'test_juggling'
  | 'test_sleep'
  | 'test_privacy'
  | 'test_focus'
  | 'reset_position';

export async function notifyMascot(eventType: MascotEventType, payload?: string): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke('emit_mascot_event', {
      eventType,
      payload: payload ?? null,
    });
  } catch {
    // Mascot window may be disabled or not yet initialized
  }
}

export type MascotCommand = 'ready' | 'today' | 'assistant' | 'timer' | 'roam' | 'bubbles';

export interface MascotStatus {
  enabled: boolean;
  roam: boolean;
  bubbles: boolean;
  scale: number;
  outfit: MascotOutfit;
  locked: boolean;
  completed: number;
  total: number;
  timer: { running: boolean; remaining: number; total: number; isBreak: boolean } | null;
}

export function sendMascotCommand(command: MascotCommand) {
  return emitTo('main', 'dali://mascot-command', command);
}

export function publishMascotStatus(status: MascotStatus) {
  return emitTo('mascot', 'dali://mascot-status', status).catch(() => {});
}

// StrictMode can dispose the window before the native listener finishes registering.
export function subscribeMascot<T>(name: string, receive: (payload: T) => void, ready?: () => void) {
  let active = true;
  const pending = listen<T>(name, event => {
    if (active) receive(event.payload);
  });
  void pending.then(() => { if (active) ready?.(); }).catch(() => {});
  return () => {
    active = false;
    void pending.then(stop => stop()).catch(() => {});
  };
}
