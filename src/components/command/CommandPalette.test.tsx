import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { CommandPalette } from './CommandPalette';
import { TaskProvider } from '../../app/providers/TaskProvider';

describe('CommandPalette', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
      'dali_tasks',
      JSON.stringify([
        {
          id: 'cmd-t1',
          title: 'Özel Fatura Gönder',
          notes: null,
          scheduled_date: '2026-11-28',
          status: 'open',
          sort_order: 0,
          created_at: '2026-11-28T08:00:00Z',
          updated_at: '2026-11-28T08:00:00Z',
          completed_at: null,
          source_task_id: null,
          rollover_count: 0,
          reminder_at: null,
          recurrence_rule_id: null,
        },
      ])
    );
  });

  it('filters views and tasks and navigates cleanly on Enter', async () => {
    const onNavigate = vi.fn();
    const onClose = vi.fn();

    render(
      <TaskProvider>
        <CommandPalette
          isOpen={true}
          onClose={onClose}
          onNavigate={onNavigate}
          onOpenQuickCapture={vi.fn()}
          onToggleWidgetMode={vi.fn()}
        />
      </TaskProvider>
    );

    const input = screen.getByPlaceholderText(/Sayfa, görev, proje/i);
    fireEvent.change(input, { target: { value: 'Özel Fatura' } });

    await waitFor(() => {
      expect(screen.getByText('Özel Fatura Gönder')).toBeInTheDocument();
    });

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenCalledWith('today');
  });
});
