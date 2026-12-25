import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from '../api/client';
import type { AppConfig, UserRead, UserSettings } from '../api/types';
import RequireAuth from '../components/RequireAuth';
import { queryClient } from '../lib/queryClient';
import { useAuthStore } from '../store/authStore';
import { DEFAULT_SETTINGS, useSettingsStore } from '../store/settingsStore';
import Login from './Login';
import Register from './Register';

// three.js needs WebGL, which jsdom does not have; the backdrop is decoration.
vi.mock('../components/IsoBackground', () => ({ default: () => null }));

const user = (settings: Partial<UserSettings> = {}): UserRead => ({
  id: 1,
  email: 'alice@example.com',
  name: 'Alice',
  created_at: '2026-01-01T00:00:00Z',
  settings: { ...DEFAULT_SETTINGS, ...settings },
});

const config = (change: Partial<AppConfig> = {}): AppConfig => ({
  version: '1.2.3',
  allow_registration: true,
  first_run: false,
  local: false,
  max_upload_mb: 100,
  ...change,
});

function Address() {
  const { pathname, search } = useLocation();
  return <p>{pathname + search}</p>;
}

function renderAt(path: '/login' | '/register' | '/upload?machine=3') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route element={<RequireAuth />}>
            <Route path="/" element={<p>Project list</p>} />
            <Route path="/upload" element={<Address />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function signIn(
  email: string,
  password: string,
  labels = { email: 'Email', password: 'Password' },
) {
  fireEvent.change(screen.getByLabelText(labels.email), { target: { value: email } });
  fireEvent.change(screen.getByLabelText(labels.password), { target: { value: password } });
}

beforeEach(() => {
  vi.spyOn(api, 'config').mockResolvedValue(config());
  vi.spyOn(api, 'me').mockImplementation(async () => useAuthStore.getState().user ?? user());
  vi.spyOn(api, 'updateMe').mockResolvedValue(user());
});
afterEach(() => {
  vi.restoreAllMocks();
  useAuthStore.getState().clearSession();
  useSettingsStore.setState(DEFAULT_SETTINGS);
});

describe('sign-in', () => {
  it('lets you pick the language and theme first, and keeps them for the account', async () => {
    vi.spyOn(api, 'login').mockResolvedValue({
      access_token: 'alice-token',
      token_type: 'bearer',
      user: user({ theme: 'dark', default_view: 'top' }),
    });
    renderAt('/login');

    fireEvent.click(await screen.findByRole('button', { name: 'DE Deutsch' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hell' }));
    expect(screen.getByRole('heading', { name: 'Anmelden' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'DE Deutsch' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(useSettingsStore.getState().theme).toBe('light');
    expect(api.updateMe).not.toHaveBeenCalled();

    signIn('alice@example.com', 'secret-123', { email: 'E-Mail-Adresse', password: 'Passwort' });
    fireEvent.click(screen.getByRole('button', { name: 'Anmelden' }));

    expect(await screen.findByText('Project list')).toBeInTheDocument();
    const settings = useSettingsStore.getState();
    expect([settings.language, settings.theme]).toEqual(['de', 'light']);
    expect(settings.default_view).toBe('top'); // the rest is the account's
    expect(api.updateMe).toHaveBeenCalledWith({ settings: { language: 'de', theme: 'light' } });
    // Signed in without a second round trip to verify the new token.
    expect(queryClient.getQueryData(['me', 'alice-token'])).toMatchObject({ id: 1 });
  });

  it('takes the account’s settings when nothing was picked', async () => {
    useSettingsStore.setState({ theme: 'light' });
    vi.spyOn(api, 'login').mockResolvedValue({
      access_token: 'alice-token',
      token_type: 'bearer',
      user: user({ theme: 'dark', language: 'de' }),
    });
    renderAt('/login');
    await screen.findByLabelText('Email');
    signIn('alice@example.com', 'secret-123');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Project list')).toBeInTheDocument();
    expect(useSettingsStore.getState().theme).toBe('dark');
    expect(useSettingsStore.getState().language).toBe('de');
    expect(api.updateMe).not.toHaveBeenCalled();
  });
});

describe('the page after signing in', () => {
  async function signInAgain() {
    vi.spyOn(api, 'login').mockResolvedValue({
      access_token: 'new-token',
      token_type: 'bearer',
      user: user(),
    });
    await screen.findByLabelText('Email');
    signIn('alice@example.com', 'secret-123');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  }

  it('is the one asked for without a session', async () => {
    renderAt('/upload?machine=3');
    await signInAgain();
    expect(await screen.findByText('/upload?machine=3')).toBeInTheDocument();
  });

  it('is the one on which the session ran out', async () => {
    useAuthStore.getState().setSession('old-token', user());
    renderAt('/upload?machine=3');
    await screen.findByText('/upload?machine=3');
    act(() => useAuthStore.getState().clearSession());
    await signInAgain();
    expect(await screen.findByText('/upload?machine=3')).toBeInTheDocument();
  });

  it('is the project list after signing out', async () => {
    useAuthStore.getState().setSession('old-token', user());
    renderAt('/upload?machine=3');
    await screen.findByText('/upload?machine=3');
    act(() => useAuthStore.getState().signOut());
    await signInAgain();
    expect(await screen.findByText('Project list')).toBeInTheDocument();
  });
});

describe('a server that does not answer', () => {
  it('still shows the sign-in form', async () => {
    vi.spyOn(api, 'config').mockRejectedValue(new Error('offline'));
    renderAt('/login');
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });
});

describe('a new instance', () => {
  it('opens with the form for its first account', async () => {
    vi.spyOn(api, 'config').mockResolvedValue(config({ first_run: true }));
    renderAt('/login');
    expect(await screen.findByRole('heading', { name: 'Set up CentriMinds' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create account' })).toBeInTheDocument();
    // Nobody could sign in yet.
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
  });
});

describe('the desktop app', () => {
  it.each(['/login', '/register'] as const)('asks to be started again at %s', async (path) => {
    vi.spyOn(api, 'config').mockResolvedValue(config({ local: true, allow_registration: false }));
    renderAt(path);
    expect(
      await screen.findByRole('heading', { name: 'Start CentriMinds once more' }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Password')).toBeNull();
  });
});

describe('closed sign-up', () => {
  beforeEach(() => {
    vi.spyOn(api, 'config').mockResolvedValue(config({ allow_registration: false }));
  });

  it('is not offered on the sign-in page', async () => {
    renderAt('/login');
    expect(await screen.findByText(/Ask whoever runs this CentriMinds/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Create one' })).toBeNull();
  });

  it('says how an account is created instead of showing the form', async () => {
    renderAt('/register');
    expect(await screen.findByText('centriminds users add')).toBeInTheDocument();
    expect(screen.queryByLabelText('Email')).toBeNull();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  });
});

describe('sign-up', () => {
  it('checks the password in the chosen language before sending', () => {
    const register = vi.spyOn(api, 'register');
    useSettingsStore.setState({ language: 'de' });
    renderAt('/register');
    fireEvent.change(screen.getByLabelText('E-Mail-Adresse'), {
      target: { value: 'alice@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Passwort'), { target: { value: 'secret-123' } });
    fireEvent.change(screen.getByLabelText('Passwort bestätigen'), {
      target: { value: 'secret-124' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Konto erstellen' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Die Passwörter stimmen nicht überein.');
    expect(register).not.toHaveBeenCalled();
  });

  it('gives a new account the settings this browser already uses', async () => {
    useSettingsStore.setState({ theme: 'light', language: 'de' });
    vi.spyOn(api, 'register').mockResolvedValue({
      access_token: 'alice-token',
      token_type: 'bearer',
      user: user(),
    });
    renderAt('/register');
    fireEvent.change(screen.getByLabelText('E-Mail-Adresse'), {
      target: { value: 'alice@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Passwort'), { target: { value: 'secret-123' } });
    fireEvent.change(screen.getByLabelText('Passwort bestätigen'), {
      target: { value: 'secret-123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Konto erstellen' }));

    expect(await screen.findByText('Project list')).toBeInTheDocument();
    expect(useSettingsStore.getState().theme).toBe('light');
    expect(useSettingsStore.getState().language).toBe('de');
    expect(api.updateMe).toHaveBeenCalledWith({
      settings: { ...DEFAULT_SETTINGS, theme: 'light', language: 'de' },
    });
  });
});
