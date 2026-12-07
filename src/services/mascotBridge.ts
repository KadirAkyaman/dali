import { invoke, isTauri } from '@tauri-apps/api/core';

export type MascotEventType =
  | 'task_creating'
  | 'task_created'
  | 'task_completed'
  | 'test_celebrate'
  | 'test_paint'
  | 'test_excited'
  | 'test_jump'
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
}): Promise<void> {
  if (!isTauri()) return;
  try {
    if (options.enabled) {
      await invoke('show_mascot_window');
      // Give Webview a brief moment to register listeners if freshly created, then sync config
      const pushConfig = () =>
        invoke('emit_mascot_config', {
          roam: options.roam,
          bubbles: options.bubbles,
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
