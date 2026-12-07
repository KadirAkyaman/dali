import { invoke, isTauri } from '@tauri-apps/api/core';
import type { MascotOutfit } from '../features/mascot/mascotEngine';

export type MascotEventType =
  | 'task_creating'
  | 'task_created'
  | 'task_completed'
  | 'focus_started'
  | 'password_focus'
  | 'password_blur'
  | 'test_celebrate'
  | 'test_paint'
  | 'test_excited'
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

export async function syncMascotWindow(options: {
  enabled: boolean;
  roam: boolean;
  bubbles: boolean;
  scale?: number;
  outfit?: MascotOutfit;
}): Promise<void> {
  if (!isTauri()) return;
  try {
    if (options.enabled) {
      await invoke('show_mascot_window');
      const pushConfig = () =>
        invoke('emit_mascot_config', {
          roam: options.roam,
          bubbles: options.bubbles,
          scale: options.scale ?? 0.85,
          outfit: options.outfit ?? 'artist',
        }).catch(() => {});
      await pushConfig();
      window.setTimeout(() => {
        void pushConfig();
      }, 650);
    } else {
      await invoke('hide_mascot_window');
    }
  } catch {
    // ignore in non-desktop environments
  }
}
