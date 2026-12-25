// Sign-in page (/login). Whoever is signed in leaves it for the page
// RequireAuth sent them from, else the project list; the first visitor of a new
// instance goes to the sign-up. The desktop app has no sign-in: its page says
// how to open it.
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import type { To } from 'react-router';

import { api } from '../api/client';
import { startSession } from '../components/auth/session';
import AuthShell from '../components/AuthShell';
import FormError from '../components/FormError';
import { useAppConfig } from '../hooks/queries';
import { usePageTitle } from '../hooks/usePageTitle';
import { useI18n } from '../i18n';
import { useAuthStore } from '../store/authStore';

const LINK = 'text-accent-300 hover:text-accent-200';

export default function Login() {
  const { t } = useI18n();
  usePageTitle(t('app.auth.signIn.title'));
  const asked = (useLocation().state as { from?: To } | null)?.from;
  const token = useAuthStore((s) => s.token);
  const config = useAppConfig();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  // Starting the session is what leads away from here; a second way, after the
  // request, would race this one.
  if (token) return <Navigate to={asked ?? '/'} replace />;
  // Nobody can sign in where no account exists yet. The form waits for that
  // answer, so the page never changes under someone who is typing.
  if (config.isPending) return null;
  if (config.data?.first_run) return <Navigate to="/register" replace />;
  if (config.data?.local) {
    return (
      <AuthShell title={t('app.auth.local.title')} subtitle={t('app.auth.local.subtitle')}>
        <p className="text-sm leading-relaxed text-ink-200">{t('app.auth.local.body')}</p>
      </AuthShell>
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      startSession(await api.login({ email, password }));
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title={t('app.auth.signIn.title')}
      subtitle={t('app.auth.signIn.subtitle')}
      footer={
        config.data?.allow_registration ? (
          <>
            {t('app.auth.signIn.noAccount')}{' '}
            <Link to="/register" className={LINK}>
              {t('app.auth.signIn.createOne')}
            </Link>
          </>
        ) : (
          t('app.auth.signIn.needAccess')
        )
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label" htmlFor="email">
            {t('app.auth.email')}
          </label>
          <input
            id="email"
            required
            type="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            className="input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('app.auth.emailPlaceholder')}
          />
        </div>
        <div>
          <label className="label" htmlFor="password">
            {t('app.auth.password')}
          </label>
          <input
            id="password"
            required
            type="password"
            autoComplete="current-password"
            className="input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <FormError error={error} />

        <button
          type="submit"
          className="btn btn-primary w-full py-2.5"
          disabled={submitting || !email || !password}
        >
          {submitting ? t('app.auth.signIn.submitting') : t('app.auth.signIn.submit')}
        </button>
      </form>
    </AuthShell>
  );
}
