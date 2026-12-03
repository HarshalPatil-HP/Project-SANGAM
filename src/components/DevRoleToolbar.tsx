import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../context/AppContext';
import {
  resetAllDemoData,
  setDevHostApprovalStatus,
  switchDevRole,
} from '../store/hackaddaStore';
import type { UserRole } from '../types/hackadda';

const ROLE_OPTIONS: { role: UserRole; label: string; persona: string }[] = [
  { role: 'visitor', label: 'Visitor', persona: 'Signed out' },
  { role: 'member', label: 'Member', persona: 'Asha Nair' },
  { role: 'leader', label: 'Leader', persona: 'Kabir Rao' },
  { role: 'host', label: 'Host', persona: 'Farah Sheikh' },
  { role: 'operator', label: 'Operator', persona: 'Dev Verma' },
];

export const DevRoleToolbar: React.FC = () => {
  const { store, currentUser } = useAppStore();
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const navigate = useNavigate();

  const farahOrg = store.hostOrgs.find((o) => o.repMemberId === 'mem-farah');

  const handleRoleChange = async (role: UserRole) => {
    setSwitching(true);
    await switchDevRole(role);
    setSwitching(false);
  };

  return (
    <div className="fixed bottom-20 md:bottom-4 right-4 z-40">
      {open ? (
        <div className="w-80 bg-light-surface-container-lowest border-2 border-light-on-surface p-gutter-md flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-xs">
            <span className="font-mono text-mono-sm font-semibold uppercase text-light-on-surface">
              DEMO ROLE SWITCHER
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-gutter-xs py-1 font-mono text-mono-sm border border-light-outline-variant hover:border-light-on-surface"
            >
              Close
            </button>
          </div>

          <p className="font-body text-body-sm text-light-on-surface-variant">
            Active:{' '}
            <strong className="text-light-on-surface">
              {currentUser ? `${currentUser.name} (${store.activeRole})` : 'Visitor (Signed out)'}
            </strong>
          </p>

          <div className="grid grid-cols-2 gap-gutter-xs">
            {ROLE_OPTIONS.map((opt) => {
              const active = store.activeRole === opt.role;
              return (
                <button
                  key={opt.role}
                  type="button"
                  disabled={switching}
                  onClick={() => handleRoleChange(opt.role)}
                  className={`px-gutter-sm py-gutter-xs min-h-[40px] text-left border font-mono text-mono-sm transition-colors ${
                    active
                      ? 'bg-light-on-surface text-light-inverse-on-surface border-light-on-surface'
                      : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant hover:border-light-on-surface'
                  }`}
                >
                  <span className="block font-semibold">{opt.label}</span>
                  <span className="block text-[12px] opacity-80">{opt.persona}</span>
                </button>
              );
            })}
          </div>

          {store.activeRole === 'host' && farahOrg && (
            <div className="pt-gutter-xs border-t border-light-outline-variant flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                HOST APPROVAL STATUS
              </span>
              <div className="grid grid-cols-3 gap-gutter-xs">
                {(['approved', 'pending', 'revoked'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setDevHostApprovalStatus(st)}
                    className={`py-1.5 px-2 font-mono text-mono-sm border uppercase ${
                      farahOrg.status === st
                        ? 'bg-light-primary text-light-on-primary border-light-primary'
                        : 'bg-light-surface-container-lowest border-light-outline-variant'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="pt-gutter-xs border-t border-light-outline-variant flex items-center justify-between gap-gutter-xs">
            <button
              type="button"
              onClick={() => {
                navigate('/ops');
                setOpen(false);
              }}
              className="px-gutter-sm py-1.5 font-mono text-mono-sm border border-light-outline-variant hover:border-light-on-surface"
            >
              Open Ops Queue
            </button>
            <button
              type="button"
              onClick={() => resetAllDemoData()}
              className="px-gutter-sm py-1.5 font-mono text-mono-sm border border-light-error text-light-error hover:bg-light-error-container"
            >
              Reset Seed Data
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="px-gutter-sm min-h-[40px] bg-light-inverse-surface text-light-inverse-on-surface border border-light-on-surface font-mono text-mono-sm flex items-center gap-gutter-xs hover:opacity-90"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            admin_panel_settings
          </span>
          <span>Role: {store.activeRole.toUpperCase()}</span>
        </button>
      )}
    </div>
  );
};
