import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from '../api/client';
import type { AppConfig, UserRead } from '../api/types';
import { queryClient } from '../lib/queryClient';
import { useAuthStore } from '../store/authStore';
import { DEFAULT_SETTINGS, useSettingsStore } from '../store/settingsStore';
import Layout from './Layout';
import RequireAuth from './RequireAuth';

const alice: UserRead = {
  id: 1,
  email: 'alice@example.com',
  name: 'Alice',
  created_at: '',
  settings: DEFAULT_SETTINGS,
};

const config: AppConfig = {
  version: '1.2.3',
  allow_registration: false,
  first_run: false,
  local: false,
  max_upload_mb: 100,
};

function renderAt(path: string) {
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<p>Sign-in page</p>} />
          <Route element={<RequireAuth />}>
            <Route element={<Layout />}>
              <Route index element={<p>Project list</p>} />
              <Route path="upload" element={<p>Upload page</p>} />
              <Route path="settings" element={<h1>Settings page</h1>} />
            </Route>
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const menuButton = () => screen.getByRole('button', { name: /Alice/ });

describe('Layout', () => {
  beforeEach(() => {
    useAuthStore.getState().setSession('alice-token', alice);
    queryClient.setQueryData(['me', 'alice-token'], alice);
    vi.spyOn(api, 'config').mockResolvedValue(config);
    // Cached data of this account, which signing out must drop.
    queryClient.setQueryData(['projects'], [{ id: 1, name: 'Alice’s decanter' }]);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().clearSession();
    useSettingsStore.setState(DEFAULT_SETTINGS);
  });

  it('signs out to the login page and forgets everything cached', () => {
    renderAt('/');
    fireEvent.click(menuButton());
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(screen.getByText('Sign-in page')).toBeInTheDocument();
    expect(useAuthStore.getState().token).toBeNull();
    expect(queryClient.getQueryData(['projects'])).toBeUndefined();
  });

  it('has nobody to sign out in the desktop app', async () => {
    vi.mocked(api.config).mockResolvedValue({ ...config, local: true });
    renderAt('/');
    fireEvent.click(menuButton());

    expect(await screen.findByText('On this computer')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.queryByText('alice@example.com')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
  });

  it('opens Settings from the account menu', () => {
    renderAt('/');
    const button = menuButton();
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();

    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('alice@example.com')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Settings' }));

    expect(screen.getByRole('heading', { name: 'Settings page' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();
  });

  it('closes the menu on Escape and hands focus back to its button', () => {
    renderAt('/');
    fireEvent.click(menuButton());
    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
    expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
    expect(menuButton()).toHaveFocus();
  });

  it('keeps the top bar to the logo and the account menu', () => {
    renderAt('/upload');
    const bar = screen.getByRole('banner');
    expect(within(bar).getAllByRole('link')).toHaveLength(1);
    expect(
      within(bar).getByRole('link', { name: 'CentriMinds by Protominds: home' }),
    ).toHaveAttribute('href', '/');
    expect(within(bar).queryByRole('link', { name: /projects/i })).toBeNull();
  });

  it('speaks German when chosen', () => {
    useSettingsStore.setState({ language: 'de' });
    renderAt('/');
    fireEvent.click(screen.getByRole('button', { name: 'Alice Kontomenü' }));
    expect(screen.getByRole('link', { name: 'Einstellungen' })).toHaveAttribute(
      'href',
      '/settings',
    );
    expect(screen.getByRole('button', { name: 'Abmelden' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Über CentriMinds' })).toBeInTheDocument();
  });
});
