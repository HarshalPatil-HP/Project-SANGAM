import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SeatMatrix } from '../components/SeatMatrix';
import { useAppStore } from '../context/AppContext';
import {
  archiveTeam,
  createNewTeam,
  decideJoinRequest,
  getTeamRemainingSeats,
  publishTeamOpening,
  removeTeamMember,
  reopenTeamRecruitment,
  simulateConcurrentSeatFill,
  toggleOpeningPause,
  transferTeamLeadership,
  updateCoordinationLink,
} from '../store/hackaddaStore';
import type { EventMode, JoinRequest, TeamOpening } from '../types/hackadda';

export const LeaderWorkspacePage: React.FC = () => {
  const { store, currentUser } = useAppStore();
  const navigate = useNavigate();

  const ledTeams = currentUser
    ? store.teams.filter((t) => t.leaderId === currentUser.id && t.status !== 'archived')
    : [];

  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const activeTeam =
    ledTeams.find((t) => t.id === selectedTeamId) || ledTeams[0] || null;

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showNewOpeningForm, setShowNewOpeningForm] = useState(false);

  // Create team form state
  const publishedEvents = store.events.filter((e) => e.status === 'published');
  const [newTeamEventId, setNewTeamEventId] = useState(publishedEvents[0]?.id ?? '');
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamDesc, setNewTeamDesc] = useState('');
  const [newTeamSize, setNewTeamSize] = useState(4);
  const [newTeamCoordLink, setNewTeamCoordLink] = useState('https://discord.gg/new-hackadda-team');
  const [newTeamSkills, setNewTeamSkills] = useState('React, Figma');

  // New opening form state
  const [opRole, setOpRole] = useState('Frontend Developer');
  const [opSkill, setOpSkill] = useState('React / Frontend');
  const [opSeats, setOpSeats] = useState(1);
  const [opExp, setOpExp] = useState<TeamOpening['experience']>('Beginner-friendly');
  const [opMode, setOpMode] = useState<EventMode>('Hybrid');
  const [opAvail, setOpAvail] = useState('Hackathon sprint weekends (IST)');

  // Coordination link edit
  const [coordInput, setCoordInput] = useState(activeTeam?.coordinationLink ?? '');
  const [coordMsg, setCoordMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setCoordInput(activeTeam?.coordinationLink ?? '');
    setCoordMsg(null);
  }, [activeTeam?.id, activeTeam?.coordinationLink]);

  // Conflict & Stale Snapshot for "Simulate other leader"
  const [staleSnapshot, setStaleSnapshot] = useState<{
    teamId: string;
    requests: JoinRequest[];
  } | null>(null);
  const [conflictBanner, setConflictBanner] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Confirmation dialogs
  const [confirmState, setConfirmState] = useState<
    | { kind: 'transfer'; memberId: string; memberName: string }
    | { kind: 'remove'; memberId: string; memberName: string }
    | { kind: 'archive' }
    | null
  >(null);

  if (!currentUser) {
    return (
      <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-12">
        <div className="max-w-lg border border-light-on-surface bg-light-surface-container-lowest p-6 sm:p-8 flex flex-col gap-5">
          <p className="font-mono text-mono-sm text-light-primary uppercase">SIGN IN REQUIRED</p>
          <h1 className="font-headline text-headline-md">Sign in to open Leader Workspace</h1>
          <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
            Create an event-specific team, publish bounded openings, and review applicant introductions.
          </p>
          <button
            type="button"
            onClick={() => navigate('/auth?returnTo=/workspace')}
            className="self-start px-5 min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-md"
          >
            Sign in to continue
          </button>
        </div>
      </div>
    );
  }

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setActionMsg(null);
    const res = await createNewTeam({
      eventId: newTeamEventId,
      name: newTeamName,
      description: newTeamDesc,
      targetSize: Number(newTeamSize),
      coordinationLink: newTeamCoordLink,
      missingSkills: newTeamSkills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setBusy(false);
    if (!res.ok) {
      setActionMsg({ kind: 'err', text: res.error || 'Could not create team.' });
      return;
    }
    setShowCreateForm(false);
    setNewTeamName('');
    setNewTeamDesc('');
    if (res.team) setSelectedTeamId(res.team.id);
    setActionMsg({ kind: 'ok', text: `Team "${res.team?.name}" created. Publish an opening below.` });
  };

  const handlePublishOpening = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeam) return;
    setBusy(true);
    setActionMsg(null);
    const res = await publishTeamOpening(activeTeam.id, {
      roleTitle: opRole,
      neededSkill: opSkill,
      seatsAllocated: Number(opSeats),
      experience: opExp,
      mode: opMode,
      availability: opAvail,
    });
    setBusy(false);
    if (!res.ok) {
      setActionMsg({ kind: 'err', text: res.error || 'Failed to publish opening.' });
      return;
    }
    setShowNewOpeningForm(false);
    setActionMsg({ kind: 'ok', text: 'Opening published to Team Builder.' });
  };

  const handleSimulateOtherLeader = async () => {
    if (!activeTeam) return;
    const livePending = store.requests.filter(
      (r) => r.teamId === activeTeam.id && r.status === 'pending'
    );
    setStaleSnapshot({
      teamId: activeTeam.id,
      requests: [...livePending],
    });
    setBusy(true);
    const res = await simulateConcurrentSeatFill(activeTeam.id);
    setBusy(false);
    if (!res.ok) {
      setStaleSnapshot(null);
      setActionMsg({ kind: 'err', text: res.error || 'Could not simulate concurrent fill.' });
    } else {
      setActionMsg({
        kind: 'ok',
        text: 'Simulated another leader session filling the last seat. Now click Accept below to test conflict protection.',
      });
    }
  };

  const handleDecision = async (reqId: string, decision: 'accept' | 'decline') => {
    if (!activeTeam) return;
    setBusy(true);
    setConflictBanner(null);
    setActionMsg(null);
    const res = await decideJoinRequest(activeTeam.id, reqId, decision);
    setBusy(false);
    setStaleSnapshot(null);
    if (res.conflict) {
      setConflictBanner(res.error || 'Another decision filled this seat.');
    } else if (!res.ok) {
      setActionMsg({ kind: 'err', text: res.error || 'Decision failed.' });
    } else {
      setActionMsg({
        kind: 'ok',
        text:
          decision === 'accept'
            ? 'Applicant accepted into roster! Competing requests closed automatically.'
            : 'Request declined.',
      });
    }
  };

  const handleConfirmAction = async () => {
    if (!activeTeam || !confirmState) return;
    setBusy(true);
    if (confirmState.kind === 'remove') {
      const res = await removeTeamMember(activeTeam.id, confirmState.memberId);
      setActionMsg(
        res.ok
          ? {
              kind: 'ok',
              text: `Removed ${confirmState.memberName}. Rotate your external coordination link below. Freed seat remains unpublished until you reopen recruitment.`,
            }
          : { kind: 'err', text: res.error || 'Could not remove member.' }
      );
    } else if (confirmState.kind === 'transfer') {
      const res = await transferTeamLeadership(activeTeam.id, confirmState.memberId);
      setActionMsg(
        res.ok
          ? { kind: 'ok', text: `Leadership transferred to ${confirmState.memberName}.` }
          : { kind: 'err', text: res.error || 'Transfer failed.' }
      );
    } else if (confirmState.kind === 'archive') {
      const res = await archiveTeam(activeTeam.id);
      setActionMsg(
        res.ok
          ? { kind: 'ok', text: `Archived "${activeTeam.name}". Pending requests closed.` }
          : { kind: 'err', text: res.error || 'Archive failed.' }
      );
    }
    setBusy(false);
    setConfirmState(null);
  };

  const activeEvent = activeTeam
    ? store.events.find((e) => e.id === activeTeam.eventId)
    : undefined;
  const remainingSeats = activeTeam ? getTeamRemainingSeats(activeTeam) : 0;

  const displayedPendingRequests =
    activeTeam && staleSnapshot && staleSnapshot.teamId === activeTeam.id
      ? staleSnapshot.requests
      : activeTeam
        ? store.requests.filter((r) => r.teamId === activeTeam.id && r.status === 'pending')
        : [];

  const historicalTeamRequests = activeTeam
    ? store.requests.filter((r) => r.teamId === activeTeam.id && r.status !== 'pending')
    : [];

  return (
    <div className="max-w-[1280px] w-full mx-auto px-5 sm:px-8 py-8 lg:py-12 flex flex-col gap-8 lg:gap-10">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-light-outline-variant pb-5">
        <div className="flex flex-wrap items-center gap-4">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 px-4 min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md hover:border-light-on-surface"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_back
            </span>
            <span>My Dashboard</span>
          </Link>
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            LEADER WORKSPACE{activeTeam ? ` · ${activeTeam.name.toUpperCase()}` : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {activeTeam && remainingSeats > 0 && displayedPendingRequests.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={handleSimulateOtherLeader}
              className="px-4 min-h-[44px] font-mono text-mono-sm border border-warning bg-warning-container text-on-warning-container font-semibold hover:opacity-90"
            >
              Simulate other leader (fill last seat)
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="px-5 min-h-[44px] border border-light-on-surface bg-light-surface-container-lowest font-label text-label-md hover:bg-light-surface-container-low"
          >
            {showCreateForm ? 'Close team creator' : '+ Create new team'}
          </button>
        </div>
      </div>

      {/* Conflict Banner */}
      {conflictBanner && (
        <div
          role="alert"
          className="border-2 border-light-error bg-light-error-container p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <span
              className="material-symbols-outlined text-[24px] text-light-on-error-container shrink-0"
              aria-hidden="true"
            >
              sync_problem
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="font-headline text-headline-sm text-light-on-error-container">
                Another decision filled this seat
              </h2>
              <p className="font-body text-body-md text-light-on-error-container">
                {conflictBanner}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setConflictBanner(null);
              setStaleSnapshot(null);
            }}
            className="px-5 min-h-[44px] bg-light-error text-light-on-error font-label text-label-md shrink-0"
          >
            Reload roster
          </button>
        </div>
      )}

      {/* Feedback Banner */}
      {actionMsg && (
        <div
          role="status"
          className={`p-5 border font-body text-body-md ${
            actionMsg.kind === 'err'
              ? 'bg-light-error-container border-light-error text-light-on-error-container'
              : 'bg-success-container border-success text-on-success-container'
          }`}
        >
          {actionMsg.text}
        </div>
      )}

      {/* Create New Team Form */}
      {(showCreateForm || !activeTeam) && (
        <section className="bg-light-surface-container-lowest border border-light-on-surface p-6 lg:p-8 flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <p className="font-mono text-mono-sm text-light-primary uppercase">NEW TEAM</p>
            <h2 className="font-headline text-headline-md">
              Create an event-specific team
            </h2>
          </div>

          <form onSubmit={handleCreateTeam} className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Event (required)</span>
              <select
                value={newTeamEventId}
                onChange={(e) => setNewTeamEventId(e.target.value)}
                className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
              >
                {publishedEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} (Size {ev.minTeamSize}–{ev.maxTeamSize})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Team name (required)</span>
              <input
                type="text"
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                placeholder="e.g., Deccan Signal"
                className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
              />
            </label>

            <label className="md:col-span-2 flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Project pitch (required)</span>
              <textarea
                rows={2}
                value={newTeamDesc}
                onChange={(e) => setNewTeamDesc(e.target.value)}
                placeholder="What are you building and what role will the new teammate own?"
                className="w-full p-gutter-sm border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Target roster size</span>
              <input
                type="number"
                min={2}
                max={6}
                value={newTeamSize}
                onChange={(e) => setNewTeamSize(Number(e.target.value))}
                className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-md"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Missing skills (comma-separated)</span>
              <input
                type="text"
                value={newTeamSkills}
                onChange={(e) => setNewTeamSkills(e.target.value)}
                className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-md"
              />
            </label>

            <label className="md:col-span-2 flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Private coordination link (HTTPS only)</span>
              <input
                type="url"
                value={newTeamCoordLink}
                onChange={(e) => setNewTeamCoordLink(e.target.value)}
                className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-md"
              />
            </label>

            <div className="md:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="px-gutter-lg min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-lg"
              >
                {busy ? 'Creating...' : 'Create team'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Active Led Team Workspace */}
      {activeTeam && activeEvent && (
        <>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 border-b border-light-on-surface pb-6">
            <div className="flex flex-col gap-2">
              {ledTeams.length > 1 && (
                <div className="flex flex-wrap gap-2 mb-1">
                  {ledTeams.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setSelectedTeamId(t.id);
                        setConflictBanner(null);
                        setStaleSnapshot(null);
                      }}
                      className={`px-3 py-1.5 font-mono text-mono-sm border ${
                        t.id === activeTeam.id
                          ? 'bg-light-on-surface text-light-inverse-on-surface border-light-on-surface'
                          : 'bg-light-surface-container-lowest border-light-outline-variant'
                      }`}
                    >
                      {t.name}
                    </button>
                  ))}
                </div>
              )}
              <p className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                {activeEvent.title} · TARGET SIZE: {activeTeam.targetSize} · STATUS:{' '}
                {activeTeam.status.toUpperCase()}
              </p>
              <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface">
                {activeTeam.name}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {activeTeam.status === 'paused' && remainingSeats > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => reopenTeamRecruitment(activeTeam.id)}
                  className="px-5 min-h-[44px] border border-light-primary text-light-primary bg-light-surface-container-lowest font-label text-label-md"
                >
                  Reopen recruitment
                </button>
              )}
              <button
                type="button"
                disabled={remainingSeats <= 0}
                onClick={() => setShowNewOpeningForm((v) => !v)}
                className={`px-5 min-h-[44px] font-label text-label-md ${
                  remainingSeats > 0
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container text-light-on-surface-variant cursor-not-allowed'
                }`}
              >
                {showNewOpeningForm ? 'Cancel opening' : '+ Publish new opening'}
              </button>
            </div>
          </div>

          {/* Publish New Opening Panel */}
          {showNewOpeningForm && (
            <form
              onSubmit={handlePublishOpening}
              className="bg-light-surface-container-lowest border border-light-on-surface p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-5 items-end"
            >
              <label className="lg:col-span-2 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Role title</span>
                <input
                  type="text"
                  value={opRole}
                  onChange={(e) => setOpRole(e.target.value)}
                  className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Needed skill</span>
                <select
                  value={opSkill}
                  onChange={(e) => setOpSkill(e.target.value)}
                  className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
                >
                  <option>React / Frontend</option>
                  <option>UI/UX (Figma)</option>
                  <option>Python / ML</option>
                  <option>Flutter</option>
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Seats</span>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, remainingSeats)}
                  value={opSeats}
                  onChange={(e) => setOpSeats(Number(e.target.value))}
                  className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-md"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Experience</span>
                <select
                  value={opExp}
                  onChange={(e) => setOpExp(e.target.value as TeamOpening['experience'])}
                  className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
                >
                  <option>Beginner-friendly</option>
                  <option>Intermediate</option>
                  <option>Any level</option>
                </select>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-md"
              >
                Publish
              </button>
              <label className="sm:col-span-2 lg:col-span-3 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Availability</span>
                <input
                  type="text"
                  value={opAvail}
                  onChange={(e) => setOpAvail(e.target.value)}
                  className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
                />
              </label>
              <label className="lg:col-span-3 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Mode</span>
                <select
                  value={opMode}
                  onChange={(e) => setOpMode(e.target.value as EventMode)}
                  className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
                >
                  <option>Hybrid</option>
                  <option>In-person</option>
                  <option>Online</option>
                </select>
              </label>
            </form>
          )}

          {/* Seat Matrix Summary */}
          <div className="bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-label text-label-md">
                Authoritative Roster ({activeTeam.members.length}/{activeTeam.targetSize} filled)
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                {remainingSeats} seat{remainingSeats === 1 ? '' : 's'} remaining
              </span>
            </div>
            <SeatMatrix
              team={activeTeam}
              pendingRequestCount={displayedPendingRequests.length}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
            {/* Left: Pending Applicants Queue + Openings */}
            <section className="lg:col-span-7 flex flex-col gap-8">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-light-outline-variant pb-3 mb-5">
                  <h2 className="font-headline text-headline-md">
                    Pending Requests ({displayedPendingRequests.length})
                  </h2>
                  <span
                    className={`font-mono text-mono-sm px-2.5 py-1 font-semibold ${
                      remainingSeats === 1
                        ? 'text-on-warning-container bg-warning-container'
                        : 'text-light-on-surface-variant bg-light-surface-container'
                    }`}
                  >
                    {remainingSeats} SEAT{remainingSeats === 1 ? '' : 'S'} REMAINING
                  </span>
                </div>

                {displayedPendingRequests.length === 0 ? (
                  <div className="border border-light-outline-variant bg-light-surface-container-lowest p-6 font-body text-body-md text-light-on-surface-variant">
                    No pending applications right now.
                  </div>
                ) : (
                  <div className="flex flex-col gap-4">
                    {displayedPendingRequests.map((req) => {
                      const applicant = store.members.find((m) => m.id === req.applicantId);
                      const op = activeTeam.openings.find((o) => o.id === req.openingId);
                      const skillOverlap = applicant?.skills.some((sk) =>
                        activeTeam.missingSkills.some((ms) =>
                          ms.toLowerCase().includes(sk.toLowerCase())
                        )
                      );

                      return (
                        <article
                          key={req.id}
                          className="border border-light-outline-variant bg-light-surface-container-lowest p-5 sm:p-6 flex flex-col gap-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex flex-col gap-1">
                              <h3 className="font-title text-title-lg">
                                {applicant?.name ?? 'Applicant'} · {applicant?.college || 'Student'}
                              </h3>
                              <p className="font-mono text-mono-sm text-light-on-surface-variant">
                                {op?.roleTitle} · {applicant?.skills.join(' · ')} · Submitted{' '}
                                {req.createdAtDisplay}
                              </p>
                            </div>
                            {skillOverlap && (
                              <span className="px-2.5 py-1 bg-light-secondary-container text-light-on-secondary-container font-mono text-mono-sm shrink-0">
                                SKILL MATCH
                              </span>
                            )}
                          </div>
                          <p className="font-body text-body-md bg-light-surface-container-low p-4 border border-light-outline-variant leading-relaxed">
                            &ldquo;{req.introduction}&rdquo;
                          </p>
                          <div className="flex items-center justify-end gap-3 pt-1">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDecision(req.id, 'decline')}
                              className="px-5 min-h-[44px] border border-light-error text-light-error bg-light-surface-container-lowest font-label text-label-md hover:bg-light-error-container"
                            >
                              Decline
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDecision(req.id, 'accept')}
                              className="px-5 min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container"
                            >
                              {remainingSeats === 1 ? 'Accept into last seat' : 'Accept into team'}
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Openings Management */}
              <div>
                <h2 className="font-headline text-headline-sm border-b border-light-outline-variant pb-3 mb-4">
                  Published Openings ({activeTeam.openings.length})
                </h2>
                <div className="flex flex-col gap-3">
                  {activeTeam.openings.length === 0 ? (
                    <div className="border border-light-outline-variant bg-light-surface-container-lowest p-5 font-body text-body-sm text-light-on-surface-variant">
                      No openings published yet.
                    </div>
                  ) : (
                    activeTeam.openings.map((op) => (
                      <div
                        key={op.id}
                        className="border border-light-outline-variant bg-light-surface-container-lowest p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
                      >
                        <div className="flex flex-col gap-1">
                          <p className="font-title text-title-md">
                            {op.roleTitle} ({op.seatsAllocated} seat{op.seatsAllocated > 1 ? 's' : ''})
                          </p>
                          <p className="font-mono text-mono-sm text-light-on-surface-variant">
                            {op.neededSkill} · Cutoff {op.cutoffDisplay} · Status:{' '}
                            <strong className="uppercase">{op.status}</strong>
                          </p>
                        </div>
                        {(op.status === 'open' || op.status === 'paused') && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => toggleOpeningPause(activeTeam.id, op.id)}
                            className="px-4 min-h-[44px] border border-light-outline-variant font-label text-label-md hover:border-light-on-surface"
                          >
                            {op.status === 'open' ? 'Pause opening' : 'Resume opening'}
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Closed / Decided History for this Team */}
              {historicalTeamRequests.length > 0 && (
                <div>
                  <h2 className="font-headline text-headline-sm border-b border-light-outline-variant pb-3 mb-4">
                    Past Decisions ({historicalTeamRequests.length})
                  </h2>
                  <div className="flex flex-col gap-3">
                    {historicalTeamRequests.map((req) => {
                      const applicant = store.members.find((m) => m.id === req.applicantId);
                      return (
                        <div
                          key={req.id}
                          className="border border-light-outline-variant bg-light-surface-container-lowest p-4 sm:p-5 flex items-center justify-between gap-4"
                        >
                          <div className="flex flex-col gap-1">
                            <p className="font-body text-body-md font-medium">
                              {applicant?.name ?? 'Applicant'}
                            </p>
                            <p className="font-mono text-mono-sm text-light-on-surface-variant">
                              {req.statusReason || req.status} · {req.decidedAtDisplay || req.createdAtDisplay}
                            </p>
                          </div>
                          <span className="font-mono text-mono-sm uppercase px-2.5 py-1 border border-light-outline-variant bg-light-surface-container shrink-0">
                            {req.status}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Right: Coordination Link + Roster & Succession */}
            <aside className="lg:col-span-5 flex flex-col gap-6">
              <section className="bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
                <h2 className="font-headline text-headline-sm border-b border-light-outline-variant pb-3">
                  Private Coordination Link
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                  Visible only to active team members. Rotate this URL if you remove a member.
                </p>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={coordInput}
                    onChange={(e) => setCoordInput(e.target.value)}
                    className="flex-1 min-h-[44px] px-3 py-2 border border-light-outline-variant font-mono text-mono-sm bg-light-surface-container-lowest"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setCoordMsg(null);
                      const res = await updateCoordinationLink(
                        activeTeam.id,
                        coordInput
                      );
                      setCoordMsg(
                        res.ok
                          ? { kind: 'ok', text: 'Coordination link saved.' }
                          : { kind: 'err', text: res.error || 'Invalid URL.' }
                      );
                    }}
                    className="px-5 min-h-[44px] bg-light-on-surface text-light-inverse-on-surface font-label text-label-md"
                  >
                    Save
                  </button>
                </div>
                {coordMsg && (
                  <p
                    className={`font-body text-body-sm ${
                      coordMsg.kind === 'err' ? 'text-light-error' : 'text-on-success-container'
                    }`}
                  >
                    {coordMsg.text}
                  </p>
                )}
              </section>

              <section className="bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
                <h2 className="font-headline text-headline-sm border-b border-light-outline-variant pb-3">
                  Roster &amp; Succession
                </h2>
                <div className="divide-y divide-light-outline-variant font-body text-body-md">
                  {activeTeam.members.map((m) => (
                    <div key={m.memberId} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <span className="font-medium">
                          {m.name} {m.isLeader ? '(Leader)' : ''}
                        </span>
                        <span className="block font-mono text-mono-sm text-light-on-surface-variant">
                          {m.roleLabel}
                        </span>
                      </div>
                      {m.isLeader ? (
                        <span className="font-mono text-mono-sm text-light-on-surface-variant">
                          OWNER
                        </span>
                      ) : (
                        <div className="flex gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                kind: 'transfer',
                                memberId: m.memberId,
                                memberName: m.name,
                              })
                            }
                            className="min-h-[44px] px-2 font-mono text-mono-sm text-light-primary hover:underline"
                          >
                            Transfer
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                kind: 'remove',
                                memberId: m.memberId,
                                memberName: m.name,
                              })
                            }
                            className="min-h-[44px] px-2 font-mono text-mono-sm text-light-error hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <div className="pt-4 border-t border-light-outline-variant flex items-center justify-between gap-3">
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    Archive team (requires confirmation)
                  </span>
                  <button
                    type="button"
                    onClick={() => setConfirmState({ kind: 'archive' })}
                    className="px-4 min-h-[44px] border border-light-error text-light-error font-label text-label-md hover:bg-light-error-container"
                  >
                    Archive team
                  </button>
                </div>
              </section>
            </aside>
          </div>
        </>
      )}

      <ConfirmDialog
        open={confirmState !== null}
        title={
          confirmState?.kind === 'transfer'
            ? `Transfer leadership to ${confirmState.memberName}?`
            : confirmState?.kind === 'remove'
              ? `Remove ${confirmState.memberName} from ${activeTeam?.name}?`
              : `Archive ${activeTeam?.name}?`
        }
        description={
          confirmState?.kind === 'transfer'
            ? 'You will remain an active member, and the new leader will gain control over openings, decisions, and succession.'
            : confirmState?.kind === 'remove'
              ? 'Their access to the private coordination link ends immediately. Rotate your Discord/WhatsApp invite link afterwards. Freed seats stay unpublished until reopened.'
              : 'Archiving freezes recruitment and closes all pending join requests with a notice to applicants.'
        }
        confirmLabel={
          confirmState?.kind === 'transfer'
            ? 'Transfer leadership'
            : confirmState?.kind === 'remove'
              ? 'Remove member'
              : 'Archive team'
        }
        destructive={confirmState?.kind !== 'transfer'}
        loading={busy}
        onCancel={() => setConfirmState(null)}
        onConfirm={handleConfirmAction}
      />
    </div>
  );
};
