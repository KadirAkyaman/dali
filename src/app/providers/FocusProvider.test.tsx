import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import { FocusProvider, useFocus } from './FocusProvider';
import { TaskProvider } from './TaskProvider';
import { localFocusRepository } from '../../repositories/localFocusRepository';

const wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <TaskProvider>
    <FocusProvider>{children}</FocusProvider>
  </TaskProvider>
);

describe('FocusProvider', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('tracks custom focus durations, billable flags, and completes session into repository', async () => {
    const { result } = renderHook(() => useFocus(), { wrapper });

    act(() => {
      result.current.setDurationMinutes(45);
      result.current.setBillable(true);
      result.current.setClientId('client-test-1');
    });

    expect(result.current.timeLeft).toBe(45 * 60);
    expect(result.current.billable).toBe(true);

    await act(async () => {
      await result.current.completeCurrentSessionNow();
    });

    const sessions = localFocusRepository.getFocusSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].duration_minutes).toBe(45);
    expect(sessions[0].billable).toBe(true);
    expect(sessions[0].client_id).toBe('client-test-1');
  });
});
