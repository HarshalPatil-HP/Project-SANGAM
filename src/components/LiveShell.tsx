import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';

export function LiveShell({ children }: { children: ReactNode }) {
  const links = [['/explore', 'Explore'], ['/teams', 'Team Builder'], ['/dashboard', 'My Dashboard'],
    ['/community', 'Community'], ['/host', 'Host'], ['/account', 'My account']];
  return <div className="min-h-screen bg-light-surface text-light-on-surface font-body">
    <header className="sticky top-0 z-30 border-b border-light-outline-variant bg-light-surface">
      <nav aria-label="Primary navigation" className="mx-auto flex max-w-[1360px] flex-wrap items-center gap-5 px-5 sm:px-8 py-3">
        <NavLink to="/" className="mr-3 min-h-[44px] inline-flex items-center gap-3 font-headline text-headline-sm tracking-tight">
          <span className="inline-block h-3 w-3 bg-light-primary" aria-hidden="true" />HACKADDA
        </NavLink>
        {links.map(([to, title]) => <NavLink end={to === '/'} key={to} to={to}
          className={({ isActive }) => 'min-h-[44px] inline-flex items-center font-label text-label-lg border-b-2 '
            + (isActive ? 'text-light-primary border-light-primary' : 'text-light-on-surface-variant border-transparent')}>{title}</NavLink>)}
      </nav>
    </header>
    {children}
  </div>;
}
