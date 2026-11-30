import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import { TaskProvider, useTasks } from './TaskProvider';
import { LocalTaskRepository } from '../../repositories/localRepository';
import { ReminderService } from '../../domain/reminder/reminderService';
import { NotificationService } from '../../services/notificationService';

const Consumer = () => {
  const { allTasks, tasks, exportData, importData, selectedDate, setSelectedDate } = useTasks();
  return (
    <div>
      <span data-testid="day-count">{tasks.length}</span>
      <span data-testid="all-count">{allTasks.length}</span>
      <span data-testid="selected-date">{selectedDate}</span>
      <button type="button" onClick={() => setSelectedDate('2026-12-31')}>
        jump-future
      </button>
      <button
        type="button"
        onClick={async () => {
          const json = await exportData();
          localStorage.setItem('__test_export', json);
        }}
      >
        export
      </button>
      <button
        type="button"
        onClick={async () => {
          const raw = localStorage.getItem('__test_import') || '{}';
          await importData(raw);
        }}
      >
        import
      </button>
    </div>
  );
};

describe('TaskProvider unified data & backup', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('exposes allTasks across dates regardless of selectedDate', async () => {
    const repo = new LocalTaskRepository();
    await repo.create({
      id: 'past-1',
      title: 'Dün',
      scheduled_date: '2020-01-01',
      created_at: '2020-01-01T10:00:00.000Z',
      updated_at: '2020-01-01T10:00:00.000Z',
    });
    await repo.update('past-1', { status: 'completed', completed_at: '2020-01-01T12:00:00.000Z' });
    await repo.create({
      id: 'future-1',
      title: 'Gelecek',
      scheduled_date: '2099-01-01',
      created_at: '2026-11-28T10:00:00.000Z',
      updated_at: '2026-11-28T10:00:00.000Z',
    });

    await act(async () => {
      render(
        <TaskProvider>
          <Consumer />
        </TaskProvider>
      );
    });

    await waitFor(() => {
      expect(screen.getByTestId('all-count').textContent).toBe('2');
    });
  });

  it('exports and imports all domain collections including clients, projects, notes, habits, routines, expenses, incomes, focusSessions', async () => {
    localStorage.setItem('dali_clients', JSON.stringify([{ id: 'c1', name: 'Test Kurum' }]));
    localStorage.setItem('dali_projects', JSON.stringify([{ id: 'p1', name: 'Proje X' }]));
    localStorage.setItem('dali_expenses', JSON.stringify([{ id: 'e1', title: 'Sunucu' }]));
    localStorage.setItem('dali_one_time_incomes', JSON.stringify([{ id: 'i1', title: 'Danışmanlık' }]));
    localStorage.setItem('dali_notes_collection', JSON.stringify([{ id: 'n1', title: 'Not 1' }]));
    localStorage.setItem('dali_habits', JSON.stringify([{ id: 'h1', title: 'Su' }]));
    localStorage.setItem('dali_weekly_routines', JSON.stringify([{ dayNumber: 1, dayName: 'Pazartesi', tasks: [] }]));
    localStorage.setItem('dali_recurrence_rules', JSON.stringify([{ id: 'r1', title: 'Günlük' }]));
    localStorage.setItem('dali_focus_session_records', JSON.stringify([{ id: 'f1', duration_minutes: 25 }]));

    await act(async () => {
      render(
        <TaskProvider>
          <Consumer />
        </TaskProvider>
      );
    });

    await act(async () => {
      screen.getByText('export').click();
    });
    await waitFor(() => expect(localStorage.getItem('__test_export')).toBeTruthy());

    const exported = JSON.parse(localStorage.getItem('__test_export') || '{}');
    expect(exported.clients).toHaveLength(1);
    expect(exported.projects).toHaveLength(1);
    expect(exported.expenses).toHaveLength(1);
    expect(exported.incomes).toHaveLength(1);
    expect(exported.notes).toHaveLength(1);
    expect(exported.habits).toHaveLength(1);
    expect(exported.routines).toHaveLength(1);
    expect(exported.recurrence_rules).toHaveLength(1);
    expect(exported.focus_sessions).toHaveLength(1);

    localStorage.clear();
    localStorage.setItem('__test_import', JSON.stringify(exported));

    await act(async () => {
      screen.getByText('import').click();
    });
    await waitFor(() => expect(JSON.parse(localStorage.getItem('dali_clients') || '[]')).toHaveLength(1));

    expect(JSON.parse(localStorage.getItem('dali_clients') || '[]')).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem('dali_notes_collection') || '[]')).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem('dali_focus_session_records') || '[]')).toHaveLength(1);
  });

  it('routes ReminderService.sendNotification through NotificationService', async () => {
    const spy = vi.spyOn(NotificationService, 'sendNotification').mockResolvedValue(true);
    await ReminderService.sendNotification({
      id: 'r-test',
      title: 'Toplantı',
      notes: null,
      scheduled_date: '2026-11-28',
      status: 'open',
      sort_order: 0,
      created_at: '',
      updated_at: '',
      completed_at: null,
      source_task_id: null,
      rollover_count: 0,
      reminder_at: '10:00',
      recurrence_rule_id: null,
    });
    expect(spy).toHaveBeenCalledWith('Dali · Saat 10:00', 'Toplantı');
    spy.mockRestore();
  });
});
