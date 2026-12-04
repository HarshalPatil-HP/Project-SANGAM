import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppStore } from '../context/AppContext';
import {
  decideHostOrgGrant,
  resolveReportCase,
  toggleEventVisibilityByOps,
} from '../store/hackaddaStore';

type OpsTab = 'cases' | 'grants' | 'erasure';

export const OpsQueuePage: React.FC = () => {
  const { store, currentUser } = useAppStore();
  const [activeTab, setActiveTab] = useState<OpsTab>('cases');
  const [selectedCaseId, setSelectedCaseId] = useState<string>(store.reports[0]?.id ?? '');
  const [decisionNote, setDecisionNote] = useState('');
  const [correctedCutoff, setCorrectedCutoff] = useState('15 Dec, 23:59 IST');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [visibilityEventId, setVisibilityEventId] = useState(store.events[0]?.id ?? '');
  const [visibilityReason, setVisibilityReason] = useState('');

  const [grantReasons, setGrantReasons] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!store.reports.some((r) => r.id === selectedCaseId) && store.reports[0]) {
      setSelectedCaseId(store.reports[0].id);
    }
  }, [store.reports, selectedCaseId]);

  if (store.activeRole !== 'operator') {
    return (
      <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-12">
        <section
          role="alert"
          className="max-w-lg mx-auto w-full border-2 border-light-error bg-light-error-container p-6 sm:p-8 flex flex-col gap-5"
        >
          <div className="flex items-start gap-3">
            <span
              className="material-symbols-outlined text-[24px] text-light-on-error-container"
              aria-hidden="true"
            >
              gpp_bad
            </span>
            <div className="flex flex-col gap-1.5">
              <h1 className="font-headline text-headline-md text-light-on-error-container">
                Access denied (403)
              </h1>
              <p className="font-body text-body-md text-light-on-error-container leading-relaxed">
                This review queue requires verified reviewer access. Current role ({store.activeRole.toUpperCase()}) is not authorized to inspect moderation evidence or organization grants.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/explore"
              className="px-5 min-h-[44px] inline-flex items-center bg-light-error text-light-on-error font-label text-label-md"
            >
              Return to Explore
            </Link>
            <Link
              to="/report"
              className="px-5 min-h-[44px] inline-flex items-center border border-light-on-error-container text-light-on-error-container font-label text-label-md"
            >
              File a listing report
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const selectedCase = store.reports.find((r) => r.id === selectedCaseId) ?? store.reports[0];
  const openCount = store.reports.filter((r) => r.status === 'open').length;
  const erasedMembers = store.members.filter((m) => m.hiddenByDeletion);
  const selectedVisEvent = store.events.find((e) => e.id === visibilityEventId);

  async function handleResolve(action: 'correct' | 'hide' | 'dismiss') {
    if (!selectedCase) return;
    setFeedback(null);
    setBusyId(selectedCase.id);
    const res = await resolveReportCase({
      caseId: selectedCase.id,
      action,
      reason: decisionNote,
      correctedCutoffDisplay: correctedCutoff,
    });
    setBusyId(null);
    if (!res.ok) {
      setFeedback({ kind: 'err', text: res.error || 'Action failed.' });
      return;
    }
    setDecisionNote('');
    setFeedback({
      kind: 'ok',
      text: `${selectedCase.caseRef} resolved (${action.toUpperCase()}). Audit trail updated.`,
    });
  }

  async function handleVisibilityToggle(hide: boolean) {
    if (!selectedVisEvent) return;
    setFeedback(null);
    setBusyId(selectedVisEvent.id);
    const res = await toggleEventVisibilityByOps(selectedVisEvent.id, hide, visibilityReason);
    setBusyId(null);
    if (!res.ok) {
      setFeedback({ kind: 'err', text: res.error || 'Could not update visibility.' });
      return;
    }
    setVisibilityReason('');
    setFeedback({
      kind: 'ok',
      text: hide
        ? `"${selectedVisEvent.title}" hidden from discovery and new requests blocked.`
        : `"${selectedVisEvent.title}" restored (deadline checked automatically).`,
    });
  }

  async function handleGrantDecision(
    orgId: string,
    decision: 'approved' | 'rejected' | 'revoked'
  ) {
    setFeedback(null);
    if (decision === 'rejected' && !grantReasons[orgId]?.trim()) {
      setFeedback({ kind: 'err', text: 'Please enter a reason for rejection.' });
      return;
    }
    setBusyId(orgId);
    const res = await decideHostOrgGrant(orgId, decision, grantReasons[orgId] || '');
    setBusyId(null);
    if (!res.ok) {
      setFeedback({ kind: 'err', text: res.error || 'Could not update organizer grant.' });
      return;
    }
    setGrantReasons((prev) => ({ ...prev, [orgId]: '' }));
    setFeedback({
      kind: 'ok',
      text: `Organizer grant updated to ${decision.toUpperCase()}.`,
    });
  }

  return (
    <div className="flex flex-col">
      {/* Console Header Strip */}
      <div className="bg-light-inverse-surface text-light-inverse-on-surface border-b border-light-outline-variant">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-headline text-headline-sm">HACKADDA · REVIEW CONSOLE</span>
            <span className="px-2.5 py-1 bg-light-primary text-light-on-primary font-mono text-mono-sm">
              2FA VERIFIED · {currentUser?.name.toUpperCase()}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'cases'}
              onClick={() => setActiveTab('cases')}
              className={`px-4 min-h-[44px] font-mono text-mono-sm ${
                activeTab === 'cases'
                  ? 'bg-light-surface text-light-on-surface'
                  : 'border border-light-outline text-light-inverse-on-surface'
              }`}
            >
              REPORT CASES ({openCount} OPEN)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'grants'}
              onClick={() => setActiveTab('grants')}
              className={`px-4 min-h-[44px] font-mono text-mono-sm ${
                activeTab === 'grants'
                  ? 'bg-light-surface text-light-on-surface'
                  : 'border border-light-outline text-light-inverse-on-surface'
              }`}
            >
              HOST GRANTS ({store.hostOrgs.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'erasure'}
              onClick={() => setActiveTab('erasure')}
              className={`px-4 min-h-[44px] font-mono text-mono-sm ${
                activeTab === 'erasure'
                  ? 'bg-light-surface text-light-on-surface'
                  : 'border border-light-outline text-light-inverse-on-surface'
              }`}
            >
              ERASURE TRACKING ({erasedMembers.length})
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-[1280px] w-full mx-auto px-5 sm:px-8 py-8 lg:py-12 flex flex-col gap-8 lg:gap-10">
        {feedback && (
          <div
            role={feedback.kind === 'err' ? 'alert' : 'status'}
            className={`p-4 border font-body text-body-sm ${
              feedback.kind === 'err'
                ? 'border-light-error bg-light-error-container text-light-on-error-container'
                : 'border-light-primary bg-light-secondary-container text-light-on-secondary-container'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {activeTab === 'cases' && (
          <>
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
              {/* Left: Case Queue Table */}
              <div className="lg:col-span-5 flex flex-col gap-4">
                <div className="flex items-center justify-between border-b border-light-on-surface pb-3">
                  <h1 className="font-headline text-headline-md">
                    Report Queue ({store.reports.length})
                  </h1>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                    TARGET: 90% &lt; 2 DAYS
                  </span>
                </div>

                <div className="flex flex-col gap-3">
                  {store.reports.map((c) => {
                    const isSelected = selectedCase?.id === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSelectedCaseId(c.id);
                          setFeedback(null);
                        }}
                        className={`w-full text-left p-5 min-h-[44px] flex flex-col gap-1.5 transition-colors border bg-light-surface-container-lowest ${
                          isSelected
                            ? 'bg-light-surface-container-low border-2 border-light-primary'
                            : 'border-light-outline-variant hover:border-light-on-surface'
                        }`}
                      >
                        <div className="flex justify-between font-mono text-mono-sm">
                          <span
                            className={
                              c.status === 'resolved'
                                ? 'text-on-success-container font-semibold'
                                : c.urgency === 'URGENT'
                                  ? 'text-light-primary font-semibold'
                                  : 'text-light-on-surface-variant font-semibold'
                            }
                          >
                            {c.caseRef} · {c.status === 'resolved' ? `RESOLVED (${c.dispositionAction})` : c.urgency}
                          </span>
                          <span className="text-light-on-surface-variant">{c.createdAtDisplay}</span>
                        </div>
                        <p className="font-title text-title-md text-light-on-surface">
                          {c.targetTitle}
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {c.reporterIds.length} report(s) · Reporter identity hidden
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right: Evidence View & Disposition */}
              <div className="lg:col-span-7 flex flex-col gap-6">
                {selectedCase ? (
                  <div className="bg-light-surface-container-lowest border border-light-on-surface p-6 flex flex-col gap-5">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-light-outline-variant pb-4">
                      <div className="flex flex-col gap-1">
                        <span className="font-mono text-mono-sm text-light-primary uppercase">
                          {selectedCase.caseRef} · {selectedCase.targetType.toUpperCase()} REVIEW
                        </span>
                        <h2 className="font-headline text-headline-md text-light-on-surface">
                          {selectedCase.targetTitle}
                        </h2>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          Reason: {selectedCase.reason}
                        </p>
                      </div>
                      <span className="font-mono text-mono-sm bg-light-surface-container px-3 py-1.5">
                        ASSIGNED: {selectedCase.assignedTo}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 bg-light-surface-container-low p-5 border border-light-outline-variant font-mono text-mono-sm">
                      <div className="flex flex-col gap-1">
                        <span className="text-light-on-surface-variant block uppercase">
                          LISTED RECORD
                        </span>
                        <span className="text-light-error font-semibold">
                          {selectedCase.listedFact}
                        </span>
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-light-on-surface-variant block uppercase">
                          OFFICIAL SOURCE EVIDENCE
                        </span>
                        <span className="text-on-success-container font-semibold break-all">
                          {selectedCase.sourceEvidence}
                        </span>
                      </div>
                    </div>

                    {selectedCase.evidenceUrl && (
                      <div className="font-mono text-mono-sm">
                        <span className="text-light-on-surface-variant uppercase mr-2">
                          Evidence link:
                        </span>
                        <a
                          href={selectedCase.evidenceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-light-primary underline break-all"
                        >
                          {selectedCase.evidenceUrl}
                        </a>
                      </div>
                    )}

                    {selectedCase.status === 'resolved' ? (
                      <div className="p-5 bg-success-container text-on-success-container border border-success font-body text-body-sm flex flex-col gap-1.5">
                        <span className="font-mono text-mono-sm uppercase font-semibold">
                          RESOLVED · {selectedCase.dispositionAction} · {selectedCase.resolvedAtDisplay}
                        </span>
                        <p className="leading-relaxed">{selectedCase.dispositionNote}</p>
                      </div>
                    ) : (
                      <>
                        {selectedCase.targetType === 'event' && (
                          <label className="flex flex-col gap-2">
                            <span className="font-label text-label-md">
                              Corrected registration close (IST) if applying source correction
                            </span>
                            <input
                              type="text"
                              value={correctedCutoff}
                              onChange={(e) => setCorrectedCutoff(e.target.value)}
                              className="w-full sm:max-w-xs px-3 min-h-[44px] border border-light-outline-variant rounded-none font-mono text-mono-md"
                            />
                          </label>
                        )}

                        <label className="flex flex-col gap-2">
                          <span className="font-label text-label-md">
                            Decision note (required for every review)
                          </span>
                          <textarea
                            rows={3}
                            value={decisionNote}
                            onChange={(e) => setDecisionNote(e.target.value)}
                            placeholder="Record the verification step and why this disposition was taken."
                            className="w-full p-3 border border-light-outline-variant rounded-none font-body text-body-md"
                          />
                        </label>

                        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-light-outline-variant">
                          <div className="flex flex-wrap gap-3">
                            <button
                              type="button"
                              disabled={busyId === selectedCase.id}
                              onClick={() => handleResolve('hide')}
                              className="px-5 min-h-[44px] border border-light-error text-light-error font-label text-label-md hover:bg-light-error-container"
                            >
                              Hide listing
                            </button>
                            <button
                              type="button"
                              disabled={busyId === selectedCase.id}
                              onClick={() => handleResolve('dismiss')}
                              className="px-5 min-h-[44px] border border-light-outline-variant font-label text-label-md hover:border-light-on-surface"
                            >
                              Dismiss report
                            </button>
                          </div>
                          {selectedCase.targetType === 'event' && (
                            <button
                              type="button"
                              disabled={busyId === selectedCase.id}
                              onClick={() => handleResolve('correct')}
                              className="px-5 min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-md"
                            >
                              {busyId === selectedCase.id
                                ? 'Saving...'
                                : 'Correct source & resolve case'}
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                ) : null}

                {/* Event Hide / Restore Panel */}
                <div className="bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
                  <h3 className="font-headline text-headline-sm text-light-on-surface">
                    Hide or Restore Event Listing
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                    Hidden events leave public discovery immediately and block new team requests. Restoring an event rechecks its cutoff timestamp.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <select
                      aria-label="Select event for visibility action"
                      value={visibilityEventId}
                      onChange={(e) => setVisibilityEventId(e.target.value)}
                      className="w-full px-3 min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                    >
                      {store.events.map((ev) => (
                        <option key={ev.id} value={ev.id}>
                          {ev.title} ({ev.status.toUpperCase()})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={visibilityReason}
                      onChange={(e) => setVisibilityReason(e.target.value)}
                      placeholder="Required audit reason"
                      className="w-full px-3 min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                    />
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      disabled={busyId === visibilityEventId}
                      onClick={() => handleVisibilityToggle(true)}
                      className="px-5 min-h-[44px] border border-light-error text-light-error font-label text-label-md"
                    >
                      Hide event
                    </button>
                    <button
                      type="button"
                      disabled={busyId === visibilityEventId}
                      onClick={() => handleVisibilityToggle(false)}
                      className="px-5 min-h-[44px] border border-light-primary text-light-primary font-label text-label-md"
                    >
                      Restore event (recheck deadline)
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {activeTab === 'grants' && (
          <section className="flex flex-col gap-6">
            <div className="border-b border-light-on-surface pb-3 flex items-center justify-between">
              <h1 className="font-headline text-headline-md">
                Host Organization Authority Grants
              </h1>
              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                INDEPENDENT REVIEW REQUIRED
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {store.hostOrgs.map((org) => (
                <article
                  key={org.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex flex-col gap-1">
                      <span
                        className={`self-start px-2.5 py-0.5 font-mono text-mono-sm uppercase ${
                          org.status === 'approved'
                            ? 'bg-success-container text-on-success-container'
                            : org.status === 'pending'
                              ? 'bg-warning-container text-on-warning-container'
                              : 'bg-light-error-container text-light-on-error-container'
                        }`}
                      >
                        {org.status}
                      </span>
                      <h2 className="font-headline text-headline-sm text-light-on-surface mt-1">
                        {org.name}
                      </h2>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        Rep: {org.repName} ({org.repEmail})
                      </p>
                    </div>
                    <span className="font-mono text-mono-sm text-light-outline">
                      {org.updatedAtDisplay}
                    </span>
                  </div>

                  <div className="p-4 bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm break-all flex flex-col gap-1">
                    <span className="text-light-on-surface-variant block">AUTHORITY EVIDENCE</span>
                    <span className="text-light-on-surface">{org.authorityEvidence}</span>
                  </div>

                  <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                    Last note: {org.statusReason}
                  </p>

                  <input
                    type="text"
                    value={grantReasons[org.id] || ''}
                    onChange={(e) =>
                      setGrantReasons((prev) => ({ ...prev, [org.id]: e.target.value }))
                    }
                    placeholder="Reason (required only for rejection)"
                    className="w-full px-3 min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                  />

                  <div className="flex flex-wrap gap-3 pt-2">
                    <button
                      type="button"
                      disabled={busyId === org.id || org.status !== 'pending'}
                      onClick={() => handleGrantDecision(org.id, 'approved')}
                      className="px-5 min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-md"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === org.id || org.status !== 'pending'}
                      onClick={() => handleGrantDecision(org.id, 'rejected')}
                      className="px-5 min-h-[44px] border border-light-error text-light-error font-label text-label-md"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={busyId === org.id || org.status !== 'approved'}
                      onClick={() => handleGrantDecision(org.id, 'revoked')}
                      className="px-5 min-h-[44px] border border-light-outline-variant font-label text-label-md hover:border-light-on-surface"
                    >
                      Revoke grant
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {activeTab === 'erasure' && (
          <section className="flex flex-col gap-6">
            <div className="border-b border-light-on-surface pb-3 flex items-center justify-between">
              <h1 className="font-headline text-headline-md">
                Account Deletion &amp; Retention Schedule
              </h1>
              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                30-DAY RETENTION WINDOW
              </span>
            </div>

            {erasedMembers.length === 0 ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant p-8 font-body text-body-md text-light-on-surface-variant">
                No accounts are currently queued for erasure. Trigger an account deletion from{' '}
                <Link to="/profile" className="text-light-primary underline">
                  Profile
                </Link>{' '}
                to verify immediate hiding and retention deadline tracking here.
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {erasedMembers.map((m) => (
                  <div
                    key={m.id}
                    className="border border-light-outline-variant bg-light-surface-container-lowest p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="flex flex-col gap-1">
                      <span className="font-mono text-mono-sm text-light-error uppercase">
                        PROFILE HIDDEN · SESSIONS REVOKED
                      </span>
                      <p className="font-title text-title-md text-light-on-surface">
                        {m.name} ({m.id})
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        Requested: {m.deletionRequestedAt}
                      </p>
                    </div>
                    <span className="px-3 py-1.5 bg-light-surface-container font-mono text-mono-sm">
                      {m.retentionDeadline}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
