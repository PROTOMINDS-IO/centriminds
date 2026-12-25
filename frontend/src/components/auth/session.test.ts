import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError, api } from '../../api/client';
import type { UserRead } from '../../api/types';
import { useAuthStore } from '../../store/authStore';
import { DEFAULT_SETTINGS, useSettingsStore } from '../../store/settingsStore';
import { signInWithTicket } from './session';

const account = (name: string): UserRead => ({
  id: 1,
  email: 'me@localhost',
  name,
  created_at: '2026-01-01T00:00:00Z',
  settings: DEFAULT_SETTINGS,
});

const historyLength = () => window.history.length;

describe('signInWithTicket', () => {
  beforeEach(() => {
    vi.spyOn(api, 'redeemTicket').mockResolvedValue({
      access_token: 'new-token',
      token_type: 'bearer',
      user: account('Abi'),
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().clearSession();
    useSettingsStore.setState(DEFAULT_SETTINGS);
    window.history.replaceState(null, '', '/');
  });

  it('starts a session and leaves no ticket in the address or the history', async () => {
    window.history.replaceState(null, '', '/projects/7?view=top#ticket=a.b-c_d.e');
    const before = historyLength();
    await signInWithTicket();

    expect(api.redeemTicket).toHaveBeenCalledWith('a.b-c_d.e');
    expect(useAuthStore.getState()).toMatchObject({ token: 'new-token', user: { name: 'Abi' } });
    expect(window.location.href).toBe(`${window.location.origin}/projects/7?view=top`);
    expect(historyLength()).toBe(before);
  });

  it('goes on with the session there is when the ticket is used up', async () => {
    useAuthStore.getState().setSession('old-token', account('Abi'));
    vi.mocked(api.redeemTicket).mockRejectedValue(
      new ApiError(403, 'used before', { code: 'invalid_ticket' }),
    );
    window.history.replaceState(null, '', '/#ticket=used');
    await signInWithTicket();

    expect(useAuthStore.getState().token).toBe('old-token');
    expect(window.location.hash).toBe('');
  });

  it('does nothing without a ticket', async () => {
    window.history.replaceState(null, '', '/#something=else');
    await signInWithTicket();
    expect(api.redeemTicket).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('#something=else');
  });
});
