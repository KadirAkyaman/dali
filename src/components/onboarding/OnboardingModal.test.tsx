import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { OnboardingModal } from './OnboardingModal';
import { DEFAULT_APP_SETTINGS } from '../../types/settings';

describe('OnboardingModal', () => {
  it('walks through 3 steps and applies preset enabled_modules', async () => {
    const onComplete = vi.fn().mockResolvedValue(undefined);
    const onSkip = vi.fn().mockResolvedValue(undefined);

    render(
      <OnboardingModal
        isOpen={true}
        initialSettings={DEFAULT_APP_SETTINGS}
        onComplete={onComplete}
        onSkip={onSkip}
      />
    );

    expect(screen.getByText("Dali'ye Hoş Geldin")).toBeInTheDocument();

    // Select Kişisel Planlama preset (hides clients/projects)
    fireEvent.click(screen.getByText('Kişisel Planlama'));
    fireEvent.click(screen.getByRole('button', { name: 'Devam Et' }));

    // Step 2: change week starts on to Pazar
    expect(screen.getByText('Haftanın Başlangıcı')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pazar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Devam Et' }));

    // Step 3: finish
    expect(screen.getByText('Kenar Çubuğu Modülleri')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Dali'yi Başlat/i }));
    });

    await waitFor(() => {
      expect(onComplete).toHaveBeenCalledTimes(1);
    });

    const payload = onComplete.mock.calls[0][0];
    expect(payload.onboarding_completed).toBe(true);
    expect(payload.week_starts_on).toBe(0);
    expect(payload.enabled_modules.clients).toBe(false);
    expect(payload.enabled_modules.habits).toBe(true);
  });
});
