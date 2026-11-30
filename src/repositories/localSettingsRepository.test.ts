import { beforeEach, describe, expect, it } from 'vitest';
import { LocalSettingsRepository } from './localRepository';

describe('LocalSettingsRepository AI memory scope migration', () => {
  beforeEach(() => localStorage.clear());

  it('enables saved memories for existing installs that predate the memory scope toggle', async () => {
    localStorage.setItem('dali_settings', JSON.stringify({
      ai_settings: { enabled: true, index_scopes: ['finance', 'tasks'] },
    }));
    const settings = await new LocalSettingsRepository().getSettings();
    expect(settings.ai_settings.index_scopes).toContain('memories');
    expect(settings.ai_settings.memory_scope_configured).toBe(true);
  });

  it('respects an explicit user choice to disable the memory scope', async () => {
    localStorage.setItem('dali_settings', JSON.stringify({
      ai_settings: { index_scopes: ['finance'], memory_scope_configured: true },
    }));
    const settings = await new LocalSettingsRepository().getSettings();
    expect(settings.ai_settings.index_scopes).not.toContain('memories');
  });
});
