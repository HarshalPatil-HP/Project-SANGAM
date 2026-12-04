import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';

export function LiveShell({ children }: { children: ReactNode }) {
  const links = [['/', 'HackAdda'], ['/explore', 'Events and teams'], ['/community', 'Community and hosting'], ['/account', 'My account']];
  return <div className="min-h-screen bg-light-surface text-light-on-surface font-body">
    <header className="sticky top-0 z-30 border-b border-light-outline-variant bg-light-surface">
      <nav aria-label="Primary navigation" className="mx-auto flex max-w-5xl flex-wrap gap-5 px-5 py-4">
        {links.map(([to, title]) => <NavLink end={to === '/'} key={to} to={to}
          className={({ isActive }) => 'min-h-[44px] inline-flex items-center ' + (isActive ? 'font-semibold underline' : '')}>{title}</NavLink>)}
      </nav>
    </header>
    {children}
  </div>;
}
