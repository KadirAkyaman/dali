import { describe, it, expect, beforeEach } from 'vitest';
import { LocalFocusRepository } from './localFocusRepository';

describe('LocalFocusRepository', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('migrates legacy dali_pomodoro_sessions and dali_focus_sessions counts once', () => {
    localStorage.setItem('dali_pomodoro_sessions', '3');
    const repo = new LocalFocusRepository();
    const sessions = repo.getSessions();
    expect(sessions.length).toBe(3);
    expect(sessions.every((s) => s.mode === 'focus' && s.duration_minutes === 25)).toBe(true);
    // Idempotent on second read
    expect(repo.getSessions().length).toBe(3);
  });

  it('records and summarizes focus minutes by date and project', () => {
    const repo = new LocalFocusRepository();
    repo.addSession({
      task_id: 't1',
      project_id: 'proj-dali',
      client_id: null,
      mode: 'focus',
      duration_minutes: 45,
      started_at: '2026-11-28T09:00:00.000Z',
      completed_at: '2026-11-28T09:45:00.000Z',
      billable: true,
    });
    repo.addSession({
      task_id: null,
      project_id: null,
      client_id: null,
      mode: 'short_break',
      duration_minutes: 5,
      started_at: '2026-11-28T09:45:00.000Z',
      completed_at: '2026-11-28T09:50:00.000Z',
      billable: false,
    });

    const focusOnly = repo.getFocusSessions();
    expect(focusOnly).toHaveLength(1);
    expect(focusOnly[0].duration_minutes).toBe(45);
    expect(repo.getTotalFocusMinutes()).toBe(45);
  });
});
