import React, { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAppStore } from '../context/AppContext';
import { SIMULATED_NOW_DISPLAY } from '../data/seedData';
import { DevRoleToolbar } from './DevRoleToolbar';
import { markNotificationsRead } from '../store/hackaddaStore';

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { store, currentUser } = useAppStore();
  const [notifOpen, setNotifOpen] = useState(false);
  const location = useLocation();

  const myNotifs = currentUser
    ? store.notifications.filter((n) => n.recipientId === currentUser.id)
    : [];
  const unreadCount = myNotifs.filter((n) => !n.read).length;

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `font-label text-label-lg py-4 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
      isActive
        ? 'text-light-primary border-light-primary'
        : 'text-light-on-surface-variant border-transparent hover:text-light-on-surface'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface font-body">
      <header className="bg-light-surface border-b border-light-outline-variant sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto px-gutter-md lg:px-page-margin h-16 flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-lg min-w-0">
            <Link
              to="/"
              className="flex items-center gap-gutter-sm min-h-[44px] whitespace-nowrap shrink-0"
            >
              <span className="w-3 h-3 bg-light-primary inline-block shrink-0" aria-hidden="true" />
              <span className="font-headline text-headline-sm tracking-tight text-light-on-surface">
                HACKADDA
              </span>
            </Link>

            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-gutter-lg">
              <NavLink to="/explore" className={navLinkClass}>
                Explore
              </NavLink>
              <NavLink to="/live-events" className={navLinkClass}>Live workspace</NavLink>
              <NavLink to="/teams" className={navLinkClass}>
                Team Builder
              </NavLink>
              {currentUser && (
                <NavLink to="/dashboard" className={navLinkClass}>
                  My Dashboard
                </NavLink>
              )}
              <NavLink to="/community" className={navLinkClass}>
                Community
              </NavLink>
              <NavLink to="/host" className={navLinkClass}>
                Host
              </NavLink>
              {store.activeRole === 'operator' && (
                <NavLink to="/ops" className={navLinkClass}>
                  Review Queue
                </NavLink>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <span
              title={`Reference time: ${SIMULATED_NOW_DISPLAY}`}
              className="hidden lg:inline-flex items-center gap-1 font-mono text-mono-sm text-light-on-surface-variant tabular-nums border border-light-outline-variant px-gutter-sm py-gutter-xs bg-light-surface-container-low whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                schedule
              </span>
              <span>ALL TIMES IST</span>
            </span>

            {currentUser && myNotifs.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  aria-label="In-app updates"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-gutter-sm min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-on-surface font-mono text-mono-sm whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    notifications
                  </span>
                  <span className="tabular-nums">{unreadCount || myNotifs.length}</span>
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-1 w-80 bg-light-surface-container-lowest border border-light-on-surface z-50 divide-y divide-light-outline-variant">
                    <div className="px-gutter-sm py-gutter-xs bg-light-surface-container-low flex items-center justify-between">
                      <span className="font-mono text-mono-sm uppercase">UPDATES</span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="font-mono text-mono-sm text-light-primary hover:underline"
                      >
                        Close
                      </button>
                    </div>
                    {myNotifs.slice(0, 4).map((n) => (
                      <Link
                        key={n.id}
                        to={n.linkTo}
                        onClick={() => {
                          void markNotificationsRead().catch(() => {});
                          setNotifOpen(false);
                        }}
                        className="block p-gutter-sm hover:bg-light-surface-container-low"
                      >
                        <p className="font-label text-label-md text-light-on-surface">{n.title}</p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">{n.detail}</p>
                        <p className="font-mono text-mono-sm text-light-outline mt-0.5">{n.createdAtDisplay}</p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}

            {currentUser ? (
              <Link
                to="/profile"
                className={`inline-flex items-center gap-gutter-xs px-gutter-sm min-h-[44px] border font-label text-label-md whitespace-nowrap shrink-0 ${
                  location.pathname === '/profile'
                    ? 'border-2 border-light-primary text-light-primary bg-light-surface-container-lowest'
                    : 'border-light-outline-variant bg-light-surface-container-lowest hover:border-light-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  person
                </span>
                <span>{currentUser.name.split(' ')[0]}</span>
              </Link>
            ) : (
              <Link
                to="/auth"
                className="inline-flex items-center justify-center px-gutter-md min-h-[44px] border border-light-on-surface bg-light-surface-container-lowest hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap shrink-0"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 pb-20 md:pb-10">{children}</main>

      {/* Mobile Bottom Tab Bar (<= 15% mobile viewport height, 44px tap targets) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-light-surface border-t border-light-on-surface grid grid-cols-5"
      >
        <NavLink
          to="/explore"
          className={({ isActive }) =>
            `min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[12px] font-label ${
              isActive ? 'text-light-primary bg-light-surface-container-low' : 'text-light-on-surface-variant'
            }`
          }
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            explore
          </span>
          <span>Explore</span>
        </NavLink>
        <NavLink
          to="/teams"
          className={({ isActive }) =>
            `min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[12px] font-label ${
              isActive ? 'text-light-primary bg-light-surface-container-low' : 'text-light-on-surface-variant'
            }`
          }
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            groups
          </span>
          <span>Teams</span>
        </NavLink>
        <NavLink
          to={currentUser ? '/dashboard' : '/auth'}
          className={({ isActive }) =>
            `min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[12px] font-label ${
              isActive ? 'text-light-primary bg-light-surface-container-low' : 'text-light-on-surface-variant'
            }`
          }
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            dashboard
          </span>
          <span>{currentUser ? 'Dash' : 'Sign in'}</span>
        </NavLink>
        <NavLink
          to="/community"
          className={({ isActive }) =>
            `min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[12px] font-label ${
              isActive ? 'text-light-primary bg-light-surface-container-low' : 'text-light-on-surface-variant'
            }`
          }
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            forum
          </span>
          <span>Comm</span>
        </NavLink>
        <NavLink
          to={store.activeRole === 'operator' ? '/ops' : '/workspace'}
          className={({ isActive }) =>
            `min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[12px] font-label ${
              isActive ? 'text-light-primary bg-light-surface-container-low' : 'text-light-on-surface-variant'
            }`
          }
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            work
          </span>
          <span>{store.activeRole === 'operator' ? 'Ops' : 'Lead'}</span>
        </NavLink>
      </nav>

    </div>
  );
};
