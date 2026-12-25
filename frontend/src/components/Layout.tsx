// Frame of the signed-in pages: a top bar with the logo (a link home) and the
// account menu, above the routed page. The bar spans the window at every
// width, its edges in line with the workspace's floating cards (12px). Each
// page gets its own error boundary, and a loading state while a lazy page
// (the workspace) loads.
import { Suspense, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';

import { useAppConfig } from '../hooks/queries';
import { useI18n } from '../i18n';
import { useAuthStore } from '../store/authStore';
import AboutDialog from './brand/AboutDialog';
import { LINKS } from './brand/links';
import ProtomindsLogo from './brand/ProtomindsLogo';
import ErrorBoundary from './ErrorBoundary';
import Logo from './Logo';
import { Loading } from './ui/controls';
import { ChevronDownIcon, MachineIcon, SettingsIcon, SignOutIcon } from './ui/icons';
import Menu, { MENU_ITEM } from './ui/Menu';

/** The account's menu under its avatar. In the desktop app it has no address
 *  and no way to sign out. */
function UserMenu() {
  const { t } = useI18n();
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);
  const local = useAppConfig().data?.local === true;
  const [aboutOpen, setAboutOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  if (!user) return null;
  const initials = (user.name || user.email)
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join('');
  const displayName = user.name || user.email.split('@')[0];

  return (
    <>
      <Menu
        className="-mr-2"
        panelClassName="w-60"
        title={displayName}
        buttonRef={buttonRef}
        buttonClassName="group flex max-w-[180px] items-center gap-2 rounded-md px-2 py-1.5 hover:bg-ink-700/60 focus-visible:ring-2 focus-visible:ring-accent-400/50 focus-visible:outline-hidden sm:max-w-[220px] lg:max-w-[280px]"
        button={
          <>
            <span
              aria-hidden
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent-500/20 text-xs font-semibold text-accent-200 ring-1 ring-accent-400/30"
            >
              {initials || '?'}
            </span>
            <span className="truncate text-sm text-ink-200 max-sm:sr-only">{displayName}</span>{' '}
            <span className="sr-only">{t('app.shell.accountMenu')}</span>
            <ChevronDownIcon
              size={12}
              className="hidden shrink-0 text-ink-300 transition-transform group-aria-expanded:rotate-180 sm:block"
            />
          </>
        }
      >
        {(close) => (
          <>
            <div className="border-b border-edge/10 px-3 py-2.5 text-xs">
              <div className="truncate text-ink-100">{user.name || t('app.shell.signedIn')}</div>
              <div className="truncate text-ink-300">
                {local ? t('app.shell.thisComputer') : user.email}
              </div>
            </div>
            <ul className="py-1">
              <li>
                <NavLink to="/machines" onClick={close} className={MENU_ITEM}>
                  <MachineIcon className="shrink-0" />
                  {t('app.machines.title')}
                </NavLink>
              </li>
              <li>
                <NavLink to="/settings" onClick={close} className={MENU_ITEM}>
                  <SettingsIcon className="shrink-0" />
                  {t('common.settings')}
                </NavLink>
              </li>
              {!local && (
                <li>
                  <button type="button" onClick={signOut} className={MENU_ITEM}>
                    <SignOutIcon className="shrink-0" />
                    {t('common.signOut')}
                  </button>
                </li>
              )}
            </ul>
            <div className="flex items-center justify-between gap-2 border-t border-edge/10 px-3 py-2 text-[11px] text-ink-300">
              <a
                href={LINKS.vendor}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-sm hover:text-ink-50"
              >
                <ProtomindsLogo withWordmark className="text-ink-100" />
                <span className="sr-only">{t('app.brand.newTab')}</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  close();
                  setAboutOpen(true);
                }}
                className="rounded-sm underline underline-offset-2 hover:text-ink-50"
              >
                {t('app.about.open')}
              </button>
            </div>
          </>
        )}
      </Menu>
      {aboutOpen && (
        <AboutDialog
          onClose={() => {
            setAboutOpen(false);
            buttonRef.current?.focus();
          }}
        />
      )}
    </>
  );
}

export default function Layout() {
  const { pathname } = useLocation();
  return (
    <div className="flex h-full flex-col bg-ink-950">
      <header className="sticky top-0 z-30 border-b border-ink-700/80 bg-ink-900/80 backdrop-blur-md">
        <div className="flex h-14 w-full items-center justify-between gap-2 px-3 sm:gap-4">
          <Logo size={28} />
          {/* Keyed by path: whatever was open closes when the page changes. */}
          <UserMenu key={pathname} />
        </div>
      </header>
      <main className="flex-1 overflow-hidden">
        {/* Keyed by path: an error on one page clears when the page changes. */}
        <ErrorBoundary key={pathname}>
          <Suspense fallback={<Loading />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
    </div>
  );
}
