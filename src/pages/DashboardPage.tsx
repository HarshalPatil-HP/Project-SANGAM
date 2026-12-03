import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppStore } from '../context/AppContext';
import { SIMULATED_NOW_DISPLAY } from '../data/seedData';
import {
  toggleSaveEvent,
  withdrawJoinRequest,
  withdrawNativeEntry,
} from '../store/hackaddaStore';

export const DashboardPage: React.FC = () => {
  const { store, currentUser, offlineMode, setOfflineMode } = useAppStore();
  const navigate = useNavigate();
  const [forceEmptyPreview, setForceEmptyPreview] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!currentUser) {
    return (
      <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-12">
        <div className="max-w-lg border border-light-on-surface bg-light-surface-container-lowest p-6 sm:p-8 flex flex-col gap-5">
          <p className="font-mono text-mono-sm text-light-primary uppercase">SIGN IN REQUIRED</p>
          <h1 className="font-headline text-headline-md">Sign in to view My Dashboard</h1>
          <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
            Track pending applications, accepted decisions, unlocked team links, and saved events.
          </p>
          <button
            type="button"
            onClick={() => navigate('/auth?returnTo=/dashboard')}
            className="self-start px-5 min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-md"
          >
            Sign in to continue
          </button>
        </div>
      </div>
    );
  }

  const activeTeams = store.teams.filter(
    (t) =>
      t.status !== 'archived' &&
      t.members.some((m) => m.memberId === currentUser.id)
  );

  const removedFromTeams = store.teams.filter(
    (t) =>
      t.removedMemberIds.includes(currentUser.id) &&
      !t.members.some((m) => m.memberId === currentUser.id)
  );

  const myRequests = store.requests.filter((r) => r.applicantId === currentUser.id);
  const savedEventIds = store.savedEventIdsByMember[currentUser.id] ?? [];
  const savedEvents = store.events.filter((e) => savedEventIds.includes(e.id));
  const myNativeEntries = store.nativeRegistrations.filter(
    (r) => r.entrantMemberId === currentUser.id
  );

  const isTrulyEmpty =
    activeTeams.length === 0 &&
    myRequests.length === 0 &&
    savedEvents.length === 0 &&
    myNativeEntries.length === 0;

  const showEmpty = forceEmptyPreview || isTrulyEmpty;

  const handleWithdraw = async (reqId: string) => {
    if (offlineMode) return;
    setBusyId(reqId);
    await withdrawJoinRequest(reqId);
    setBusyId(null);
  };

  const handleUnsave = async (eventId: string) => {
    if (offlineMode) return;
    setBusyId(eventId);
    await toggleSaveEvent(eventId);
    setBusyId(null);
  };

  return (
    <div className="max-w-[1280px] w-full mx-auto px-5 sm:px-8 py-8 lg:py-12 flex flex-col gap-8 lg:gap-10">
      {/* Offline Banner */}
      {offlineMode && (
        <div
          role="status"
          className="border border-warning bg-warning-container p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3">
            <span
              className="material-symbols-outlined text-[20px] text-on-warning-container"
              aria-hidden="true"
            >
              cloud_off
            </span>
            <p className="font-body text-body-md text-on-warning-container">
              <strong>Offline mode.</strong> Showing last synced state from {SIMULATED_NOW_DISPLAY}. Withdrawals and edits are paused until connection returns.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOfflineMode(false)}
            className="px-4 min-h-[44px] bg-warning text-on-warning font-mono text-mono-sm shrink-0"
          >
            RECONNECT
          </button>
        </div>
      )}

      {/* Header + State Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 border-b border-light-on-surface pb-6">
        <div className="flex flex-col gap-1">
          <p className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
            YOUR TEAMS &amp; APPLICATIONS
          </p>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface">
            My Dashboard
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setOfflineMode(false);
              setForceEmptyPreview(false);
            }}
            className={`px-4 min-h-[44px] font-mono text-mono-sm border ${
              !offlineMode && !forceEmptyPreview
                ? 'border-light-on-surface bg-light-on-surface text-light-inverse-on-surface'
                : 'border-light-outline-variant bg-light-surface-container-lowest'
            }`}
          >
            ACTIVE
          </button>
          <button
            type="button"
            onClick={() => {
              setForceEmptyPreview(false);
              setOfflineMode(true);
            }}
            className={`px-4 min-h-[44px] font-mono text-mono-sm border ${
              offlineMode
                ? 'border-light-on-surface bg-light-on-surface text-light-inverse-on-surface'
                : 'border-light-outline-variant bg-light-surface-container-lowest'
            }`}
          >
            OFFLINE
          </button>
          <button
            type="button"
            onClick={() => {
              setOfflineMode(false);
              setForceEmptyPreview(true);
            }}
            className={`px-4 min-h-[44px] font-mono text-mono-sm border ${
              forceEmptyPreview
                ? 'border-light-on-surface bg-light-on-surface text-light-inverse-on-surface'
                : 'border-light-outline-variant bg-light-surface-container-lowest'
            }`}
          >
            EMPTY
          </button>
        </div>
      </div>

      {showEmpty ? (
        <section className="border border-light-outline-variant bg-light-surface-container-lowest p-10 text-center flex flex-col items-center gap-5">
          <span className="material-symbols-outlined text-[36px] text-light-outline" aria-hidden="true">
            inbox
          </span>
          <div className="max-w-md flex flex-col gap-2">
            <h2 className="font-headline text-headline-md">
              No active teams or applications yet
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
              Find an eligible hackathon, inspect a team missing your skill, and submit an introduction before the IST cutoff.
            </p>
          </div>
          <Link
            to="/explore"
            className="px-6 min-h-[44px] inline-flex items-center bg-light-primary text-light-on-primary font-label text-label-lg"
          >
            Explore hackathons
          </Link>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
          {/* Left 8 Cols: Active Memberships + Decision History */}
          <div className="lg:col-span-8 flex flex-col gap-8">
            {/* Removed Notice if applicable */}
            {removedFromTeams.map((t) => (
              <div
                key={`rem-${t.id}`}
                role="status"
                className="border border-light-error bg-light-error-container p-5 font-body text-body-sm text-light-on-error-container"
              >
                <strong>Membership ended:</strong> You were removed from {t.name}. The team&apos;s private coordination link is no longer visible.
              </div>
            ))}

            {/* Active Memberships (separated from decision history) */}
            {activeTeams.length > 0 ? (
              activeTeams.map((team) => {
                const ev = store.events.find((e) => e.id === team.eventId);
                return (
                  <section
                    key={team.id}
                    className="bg-light-surface-container-lowest border-2 border-light-primary p-6 flex flex-col gap-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-light-outline-variant pb-4">
                      <div className="flex flex-col gap-1">
                        <span className="font-mono text-mono-sm text-light-primary font-semibold uppercase">
                          ACTIVE TEAM · {ev?.title}
                        </span>
                        <h2 className="font-headline text-headline-md">
                          <Link to={`/teams/${team.id}`} className="hover:underline">
                            {team.name} ({team.members.length}/{team.targetSize} Seats Filled)
                          </Link>
                        </h2>
                      </div>
                      {team.leaderId === currentUser.id && (
                        <Link
                          to="/workspace"
                          className="px-4 min-h-[44px] inline-flex items-center border border-light-outline-variant font-label text-label-md hover:border-light-on-surface"
                        >
                          Leader workspace →
                        </Link>
                      )}
                    </div>

                    <div className="bg-light-surface-container-low border border-light-primary p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex flex-col gap-1 min-w-0">
                        <p className="font-label text-label-md text-light-on-surface">
                          Team-only coordination link unlocked
                        </p>
                        <p className="font-mono text-mono-md text-light-on-surface break-all">
                          {team.coordinationLink}
                        </p>
                      </div>
                      <a
                        href={team.coordinationLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-5 min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-md shrink-0"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          open_in_new
                        </span>
                        <span>Open team link</span>
                      </a>
                    </div>

                    {ev && (
                      <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                        Reminder: Joining a team does not register you for {ev.title}. Complete registration on {ev.registrationSiteName} before {ev.regCloseDisplay}.
                      </p>
                    )}
                  </section>
                );
              })
            ) : (
              <section className="border border-light-outline-variant bg-light-surface-container-low p-6 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <h2 className="font-headline text-headline-sm">No active team membership yet</h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Private coordination links appear here once a team leader accepts your request.
                  </p>
                </div>
                <Link
                  to="/teams?oneSeat=1"
                  className="px-5 min-h-[44px] inline-flex items-center bg-light-primary text-light-on-primary font-label text-label-md shrink-0"
                >
                  Browse 1-seat teams
                </Link>
              </section>
            )}

            {/* Decision History */}
            <section>
              <h2 className="font-headline text-headline-md border-b border-light-outline-variant pb-3 mb-5">
                Applications &amp; Decisions ({myRequests.length})
              </h2>
              {myRequests.length === 0 ? (
                <div className="border border-light-outline-variant bg-light-surface-container-lowest p-6 font-body text-body-md text-light-on-surface-variant">
                  You have not submitted any join requests yet.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {myRequests.map((req) => {
                    const team = store.teams.find((t) => t.id === req.teamId);
                    const ev = store.events.find((e) => e.id === req.eventId);
                    const op = team?.openings.find((o) => o.id === req.openingId);

                    const badgeStyle =
                      req.status === 'accepted'
                        ? 'bg-success-container text-on-success-container border-success'
                        : req.status === 'pending'
                          ? 'bg-warning-container text-on-warning-container border-warning'
                          : req.status === 'declined'
                            ? 'bg-light-error-container text-light-on-error-container border-light-error'
                            : 'bg-light-surface-container text-light-on-surface-variant border-light-outline-variant';

                    return (
                      <div
                        key={req.id}
                        className="border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex flex-col gap-1">
                          <Link
                            to={`/teams/${req.teamId}`}
                            className="font-title text-title-md hover:text-light-primary"
                          >
                            {team?.name ?? 'Team'} — {op?.roleTitle ?? 'Role'}
                          </Link>
                          <p className="font-mono text-mono-sm text-light-on-surface-variant">
                            {ev?.title} ·{' '}
                            {req.decidedAtDisplay
                              ? `Updated ${req.decidedAtDisplay}`
                              : `Applied ${req.createdAtDisplay}`}
                          </p>
                          {req.statusReason && (
                            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                              {req.statusReason}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-3 self-start sm:self-center">
                          <span
                            className={`px-3 py-1 border font-mono text-mono-sm uppercase ${badgeStyle}`}
                          >
                            {req.status}
                          </span>
                          {req.status === 'pending' && (
                            <button
                              type="button"
                              disabled={offlineMode || busyId === req.id}
                              onClick={() => handleWithdraw(req.id)}
                              className={`px-4 min-h-[44px] border border-light-outline-variant text-light-on-surface font-label text-label-md ${
                                offlineMode
                                  ? 'opacity-45 cursor-not-allowed'
                                  : 'hover:border-light-on-surface'
                              }`}
                            >
                              Withdraw
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Direct Event Registrations (P1) */}
            {myNativeEntries.length > 0 && (
              <section>
                <h2 className="font-headline text-headline-sm border-b border-light-outline-variant pb-3 mb-4">
                  Direct Event Registrations ({myNativeEntries.length})
                </h2>
                <div className="flex flex-col gap-3">
                  {myNativeEntries.map((nr) => {
                    const ev = store.events.find((e) => e.id === nr.eventId);
                    return (
                      <div
                        key={nr.id}
                        className="border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-wrap items-center justify-between gap-4"
                      >
                        <div className="flex flex-col gap-1">
                          <Link
                            to={`/events/${nr.eventId}`}
                            className="font-title text-title-md hover:text-light-primary"
                          >
                            {ev?.title}
                          </Link>
                          <p className="font-mono text-mono-sm text-light-on-surface-variant">
                            Ref: {nr.confirmationRef} · {nr.submittedAtDisplay}
                            {nr.decisionReason ? ` · ${nr.decisionReason}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="px-3 py-1 border border-light-outline-variant bg-light-surface-container font-mono text-mono-sm uppercase">
                            {nr.status}
                          </span>
                          {nr.status === 'submitted' && (
                            <button
                              type="button"
                              disabled={offlineMode}
                              onClick={() => withdrawNativeEntry(nr.id)}
                              className="px-4 min-h-[44px] border border-light-outline-variant font-label text-label-md"
                            >
                              Withdraw entry
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          {/* Right 4 Cols: Saved Events */}
          <aside className="lg:col-span-4 flex flex-col gap-4">
            <h2 className="font-headline text-headline-md border-b border-light-outline-variant pb-3">
              Saved Events ({savedEvents.length})
            </h2>
            {savedEvents.length === 0 ? (
              <div className="border border-light-outline-variant bg-light-surface-container-lowest p-6 font-body text-body-sm text-light-on-surface-variant">
                No saved events yet. Save any hackathon from Explore or Event Detail.
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {savedEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-mono-sm text-light-primary font-semibold tabular-nums">
                        {ev.regCloseDisplay}
                      </span>
                      <button
                        type="button"
                        disabled={offlineMode || busyId === ev.id}
                        onClick={() => handleUnsave(ev.id)}
                        className={`font-mono text-mono-sm text-light-on-surface-variant hover:text-light-error ${
                          offlineMode ? 'opacity-45 cursor-not-allowed' : ''
                        }`}
                      >
                        Remove
                      </button>
                    </div>
                    <Link
                      to={`/events/${ev.id}`}
                      className="font-headline text-headline-sm hover:text-light-primary inline-flex items-center"
                    >
                      {ev.title}
                    </Link>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {ev.mode} · {ev.city} · {ev.sourceLabel.toUpperCase()}
                      {ev.status !== 'published' ? ` · ${ev.status.toUpperCase()}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};
