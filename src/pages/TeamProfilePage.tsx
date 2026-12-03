import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAppStore } from '../context/AppContext';
import {
  applyToOpening,
  getTeamRemainingSeats,
  isCutoffPassed,
  withdrawJoinRequest,
} from '../store/hackaddaStore';

const introDraftsByTeam = new Map<string, string>();

export const TeamProfilePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { store, currentUser } = useAppStore();
  const navigate = useNavigate();

  const team = store.teams.find((t) => t.id === id);
  const event = team ? store.events.find((e) => e.id === team.eventId) : undefined;

  const openPostings = team ? team.openings.filter((o) => o.status === 'open') : [];
  const [selectedOpeningId, setSelectedOpeningId] = useState<string>('');
  const [intro, setIntro] = useState(() => (id ? introDraftsByTeam.get(id) ?? '' : ''));
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [justSubmittedId, setJustSubmittedId] = useState<string | null>(null);

  if (!team || !event) {
    return (
      <div className="max-w-[1360px] mx-auto px-gutter-md lg:px-page-margin py-gutter-xl">
        <div className="border-2 border-light-error bg-light-error-container p-gutter-lg max-w-xl flex flex-col gap-gutter-md">
          <h1 className="font-headline text-headline-md text-light-on-error-container">
            Team not found
          </h1>
          <Link
            to="/teams"
            className="self-start px-gutter-md min-h-[44px] inline-flex items-center bg-light-error text-light-on-error font-label text-label-md"
          >
            Return to Team Builder
          </Link>
        </div>
      </div>
    );
  }

  const activeOpening =
    openPostings.find((o) => o.id === selectedOpeningId) || openPostings[0] || team.openings[0];

  const remaining = getTeamRemainingSeats(team);
  const isActiveMember = currentUser
    ? team.members.some((m) => m.memberId === currentUser.id)
    : false;
  const wasRemoved = currentUser ? team.removedMemberIds.includes(currentUser.id) : false;

  const existingPendingRequest =
    currentUser && activeOpening
      ? store.requests.find(
          (r) =>
            r.applicantId === currentUser.id &&
            r.openingId === activeOpening.id &&
            r.status === 'pending'
        )
      : undefined;

  const pendingForTeam = store.requests.filter(
    (r) => r.teamId === team.id && r.status === 'pending'
  );

  const cutoffPassed =
    event.status !== 'published' ||
    (activeOpening ? isCutoffPassed(activeOpening.cutoffIso) : isCutoffPassed(event.regCloseIso));

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!currentUser) {
      navigate(`/auth?returnTo=/teams/${team.id}`);
      return;
    }
    if (!activeOpening) {
      setSubmitError('No open role available to apply.');
      return;
    }

    setSubmitting(true);
    const res = await applyToOpening({
      teamId: team.id,
      openingId: activeOpening.id,
      introduction: intro,
    });
    setSubmitting(false);

    if (!res.ok) {
      setSubmitError(res.error || 'Could not submit join request.');
      return;
    }
    if (id) introDraftsByTeam.delete(id);
    setJustSubmittedId(res.request?.id ?? null);
  };

  const handleWithdraw = async (reqId: string) => {
    setSubmitting(true);
    await withdrawJoinRequest(reqId);
    setJustSubmittedId(null);
    setSubmitting(false);
  };

  return (
    <div className="max-w-[1280px] w-full mx-auto px-5 sm:px-8 py-8 lg:py-12 flex flex-col gap-8 lg:gap-10">
      {/* Contextual Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-light-outline-variant pb-4">
        <div className="flex items-center gap-4">
          <Link
            to="/teams"
            className="inline-flex items-center gap-1.5 px-3 min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md hover:border-light-on-surface"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_back
            </span>
            <span>Team Builder</span>
          </Link>
          <span className="font-mono text-mono-sm text-light-on-surface-variant">{team.code}</span>
        </div>
        <div className="flex items-center gap-3">
          {currentUser?.id === team.leaderId && (
            <Link
              to="/workspace"
              className="inline-flex items-center px-4 min-h-[44px] bg-light-on-surface text-light-inverse-on-surface font-label text-label-md"
            >
              Manage in Leader Workspace
            </Link>
          )}
          <Link
            to={`/report?targetType=team&targetId=${team.id}&title=${encodeURIComponent(team.name)}`}
            className="inline-flex items-center gap-1.5 px-3 min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-error text-light-on-surface-variant hover:text-light-error font-label text-label-md"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              flag
            </span>
            <span>Report team</span>
          </Link>
        </div>
      </div>

      {/* Team Header */}
      <section className="border-b border-light-on-surface pb-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="flex flex-col gap-2">
          <p className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
            <Link to={`/events/${event.id}`} className="hover:underline text-light-primary">
              {event.title}
            </Link>{' '}
            · {event.mode} ({event.city})
          </p>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface">
            {team.name}
          </h1>
          <p className="font-body text-body-lg leading-relaxed text-light-on-surface-variant max-w-prose">
            {team.description}
          </p>
        </div>
        <div className="flex flex-col items-start md:items-end gap-gutter-xs shrink-0">
          <span
            className={`px-gutter-sm py-gutter-xs border font-mono text-mono-sm uppercase tabular-nums ${
              remaining === 1
                ? 'bg-warning-container text-on-warning-container border-warning'
                : remaining === 0
                  ? 'bg-light-surface-container text-light-on-surface-variant border-light-outline-variant'
                  : 'bg-light-secondary-container text-light-on-secondary-container border-light-primary'
            }`}
          >
            {remaining === 0
              ? `FULL · ${team.members.length}/${team.targetSize} FILLED`
              : `${remaining} SEAT${remaining === 1 ? '' : 'S'} LEFT · ${team.members.length}/${team.targetSize} FILLED`}
          </span>
          <span className="font-mono text-mono-md text-light-on-surface font-semibold tabular-nums">
            Opening closes: {activeOpening?.cutoffDisplay ?? event.regCloseDisplay}
          </span>
        </div>
      </section>

      {/* Removed Member Privacy Warning */}
      {wasRemoved && !isActiveMember && (
        <div role="alert" className="border-2 border-light-error bg-light-error-container p-gutter-md">
          <p className="font-body text-body-md text-light-on-error-container">
            <strong>Access ended:</strong> You were removed from {team.name}. The private team coordination link is hidden from your account.
          </p>
        </div>
      )}

      {/* Private Coordination Link (Active Members ONLY) */}
      {isActiveMember && (
        <section className="border-2 border-light-primary bg-light-secondary-container/40 p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div>
            <p className="font-mono text-mono-sm text-light-primary font-semibold uppercase">
              ACTIVE TEAMMATE ACCESS · PRIVATE COORDINATION LINK
            </p>
            <p className="font-mono text-mono-md text-light-on-surface mt-0.5">{team.coordinationLink}</p>
          </div>
          <a
            href={team.coordinationLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-gutter-md min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-md shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              open_in_new
            </span>
            <span>Open team link</span>
          </a>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Left: Roster & Skill Gap */}
        <section className="lg:col-span-7 flex flex-col gap-8">
          <div>
            <h2 className="font-headline text-headline-md border-b border-light-outline-variant pb-3 mb-5">
              Active Roster &amp; Seat Matrix
            </h2>
            <div className="border border-light-outline-variant bg-light-surface-container-lowest divide-y divide-light-outline-variant">
              {team.members.map((m) => (
                <div key={m.memberId} className="p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="w-3 h-3 bg-light-on-surface shrink-0" aria-hidden="true" />
                    <div>
                      <p className="font-title text-title-md">
                        {m.name}{' '}
                        {m.isLeader && (
                          <span className="font-mono text-mono-sm text-light-primary uppercase ml-1.5">
                            LEADER
                          </span>
                        )}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                        {m.roleLabel} · {m.college}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-mono-sm bg-light-surface-container px-3 py-1">
                    {m.skills.join(' · ')}
                  </span>
                </div>
              ))}

              {pendingForTeam.length > 0 && remaining > 0 && (
                <div className="p-5 flex items-center justify-between gap-4 bg-warning-container/40">
                  <div className="flex items-center gap-3">
                    <span
                      className="w-3 h-3 border border-on-warning-container bg-warning-container shrink-0"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-title text-title-md text-on-warning-container">
                        Applications under leader review
                      </p>
                      <p className="font-body text-body-sm text-on-warning-container">
                        {pendingForTeam.length} applicant{pendingForTeam.length === 1 ? '' : 's'} currently pending
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-mono-sm text-on-warning-container uppercase">
                    PENDING
                  </span>
                </div>
              )}

              {openPostings.map((op, idx) => (
                <div
                  key={op.id}
                  onClick={() => setSelectedOpeningId(op.id)}
                  className={`p-5 flex flex-wrap items-center justify-between gap-4 cursor-pointer ${
                    activeOpening?.id === op.id
                      ? 'bg-light-secondary-container/60 border-2 border-light-primary'
                      : 'bg-light-secondary-container/25'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="w-3 h-3 border-2 border-dashed border-light-primary shrink-0"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-title text-title-md text-light-on-secondary-container">
                        Seat #{team.members.length + idx + 1} — Open: {op.roleTitle} ({op.seatsAllocated} seat{op.seatsAllocated > 1 ? 's' : ''})
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                        {op.experience} · {op.availability} · Closes {op.cutoffDisplay}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-mono-sm text-light-primary font-semibold uppercase">
                    OPEN
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Skill Gap Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 bg-light-surface-container-low border border-light-outline-variant p-6">
            <div>
              <h3 className="font-mono text-mono-sm text-light-on-surface-variant uppercase mb-1.5">
                REPRESENTED SKILLS
              </h3>
              <p className="font-mono text-mono-md">{team.representedSkills.join(', ')}</p>
            </div>
            <div>
              <h3 className="font-mono text-mono-sm text-light-primary uppercase mb-1.5">
                MISSING SKILL GAP
              </h3>
              <p className="font-mono text-mono-md text-light-primary font-semibold">
                {team.missingSkills.join(', ') || 'Roster complete'}
              </p>
            </div>
          </div>
        </section>

        {/* Right: Apply / Existing Request / Cutoff Passed */}
        <aside className="lg:col-span-5">
          {isActiveMember ? (
            <section className="bg-success-container border-2 border-success p-gutter-md flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-headline-sm text-on-success-container">
                You are an active member of {team.name}
              </h2>
              <p className="font-body text-body-md text-on-success-container">
                Remember: HackAdda team membership does not register you with the hackathon organizer. Complete registration on {event.registrationSiteName} before {event.regCloseDisplay}.
              </p>
              <Link
                to="/dashboard"
                className="inline-flex items-center justify-center min-h-[44px] bg-success text-on-success font-label text-label-md"
              >
                Open My Dashboard
              </Link>
            </section>
          ) : event.status !== 'published' || cutoffPassed ? (
            <section
              role="alert"
              className="bg-light-error-container border-2 border-light-error p-gutter-md flex flex-col gap-gutter-md"
            >
              <div className="flex items-start gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-[24px] text-light-on-error-container"
                  aria-hidden="true"
                >
                  schedule
                </span>
                <div>
                  <h2 className="font-headline text-headline-sm text-light-on-error-container">
                    {event.status === 'cancelled'
                      ? 'Event cancelled'
                      : event.status === 'postponed'
                        ? 'Recruitment paused (postponed)'
                        : 'Cutoff passed'}
                  </h2>
                  <p className="font-body text-body-md text-light-on-error-container mt-1">
                    {event.status === 'published'
                      ? `This opening closed at ${activeOpening?.cutoffDisplay ?? event.regCloseDisplay}. Applications submitted at or after close are rejected.`
                      : `Recruitment for ${event.title} is currently locked.`}
                  </p>
                </div>
              </div>
              <Link
                to="/teams"
                className="w-full inline-flex items-center justify-center min-h-[44px] bg-light-error text-light-on-error font-label text-label-lg"
              >
                Browse open teams
              </Link>
            </section>
          ) : existingPendingRequest ? (
            <section
              role="status"
              className="bg-success-container border-2 border-success p-gutter-md flex flex-col gap-gutter-md"
            >
              <div className="flex items-start gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-[24px] text-on-success-container"
                  aria-hidden="true"
                >
                  check_circle
                </span>
                <div>
                  <h2 className="font-headline text-headline-sm text-on-success-container">
                    {justSubmittedId === existingPendingRequest.id
                      ? 'Request submitted'
                      : 'Pending request already active'}
                  </h2>
                  <p className="font-body text-body-md text-on-success-container mt-1">
                    One pending request is allowed per opening. Submitted {existingPendingRequest.createdAtDisplay}.
                  </p>
                </div>
              </div>

              <div className="bg-light-surface-container-lowest border border-success p-gutter-sm font-body text-body-sm text-light-on-surface">
                "{existingPendingRequest.introduction}"
              </div>

              <div className="flex flex-wrap gap-gutter-sm">
                <Link
                  to="/dashboard"
                  className="flex-1 inline-flex items-center justify-center min-h-[44px] px-gutter-md bg-success text-on-success font-label text-label-md"
                >
                  Open My Dashboard
                </Link>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleWithdraw(existingPendingRequest.id)}
                  className="px-gutter-md min-h-[44px] border border-light-on-surface bg-light-surface-container-lowest font-label text-label-md"
                >
                  Withdraw
                </button>
              </div>
            </section>
          ) : team.status !== 'recruiting' || !activeOpening || remaining <= 0 ? (
            <section className="border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-headline-sm">Recruitment closed or full</h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                This team currently has no open seats. Check other teams in Team Builder.
              </p>
              <Link
                to="/teams"
                className="inline-flex items-center justify-center min-h-[44px] bg-light-on-surface text-light-inverse-on-surface font-label text-label-md"
              >
                Browse open teams
              </Link>
            </section>
          ) : (
            <form
              onSubmit={handleApply}
              className="bg-light-surface-container-lowest border border-light-on-surface p-6 lg:p-7 flex flex-col gap-5"
            >
              <div className="border-b border-light-outline-variant pb-gutter-sm">
                <h2 className="font-headline text-headline-md">
                  Apply to {activeOpening.roleTitle} seat
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Private to {team.members.find((m) => m.isLeader)?.name ?? 'Leader'}. Only one pending request allowed per opening.
                </p>
              </div>

              {openPostings.length > 1 && (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md">Select open role</span>
                  <select
                    value={activeOpening.id}
                    onChange={(e) => setSelectedOpeningId(e.target.value)}
                    className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
                  >
                    {openPostings.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.roleTitle} ({o.neededSkill})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">
                  Your introduction &amp; relevant work (required)
                </span>
                <textarea
                  rows={4}
                  value={intro}
                  onChange={(e) => {
                    const val = e.target.value;
                    setIntro(val);
                    if (id) introDraftsByTeam.set(id, val);
                  }}
                  placeholder="Share your relevant skills, links to 1–2 shipped projects, and your availability."
                  className="w-full p-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded-none font-body text-body-md focus:border-light-on-surface focus:ring-0"
                />
              </label>

              {submitError && (
                <div role="alert" className="p-gutter-sm bg-light-error-container border border-light-error font-body text-body-sm text-light-on-error-container">
                  {submitError}
                </div>
              )}

              <div className="bg-light-surface-container-low p-gutter-sm border border-light-outline-variant font-body text-body-sm text-light-on-surface-variant">
                If accepted, your other pending requests for {event.title} will close automatically, and the team&apos;s private coordination link will unlock in My Dashboard.
              </div>

              {!currentUser ? (
                <button
                  type="submit"
                  className="w-full min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
                >
                  Sign in to submit join request
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
                >
                  {submitting ? 'Submitting...' : 'Submit join request'}
                </button>
              )}
            </form>
          )}
        </aside>
      </div>
    </div>
  );
};
