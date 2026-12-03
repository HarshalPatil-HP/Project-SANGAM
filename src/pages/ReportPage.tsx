import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAppStore } from '../context/AppContext';
import { submitReport } from '../store/hackaddaStore';
import type { ReportCase } from '../types/hackadda';

const REASONS = [
  'Wrong deadline or cancelled event',
  'Broken or unsafe registration link',
  'Impersonation of college / organizer',
  'Spam or irrelevant opening',
  'Misleading or unsafe coordination link',
];

export const ReportPage: React.FC = () => {
  const { store, currentUser } = useAppStore();
  const [searchParams] = useSearchParams();

  const paramType = searchParams.get('targetType') as ReportCase['targetType'] | null;
  const paramId = searchParams.get('targetId');
  const paramTitle = searchParams.get('title');

  const selectableTargets = useMemo(() => {
    const events = store.events
      .filter((e) => e.status !== 'draft')
      .map((e) => ({
        targetType: 'event' as const,
        targetId: e.id,
        targetTitle: e.title,
        label: `Event: ${e.title}`,
      }));
    const teams = store.teams.map((t) => ({
      targetType: 'team' as const,
      targetId: t.id,
      targetTitle: `${t.name} (${t.code})`,
      label: `Team: ${t.name}`,
    }));
    const discussions = store.discussions
      .filter((d) => !d.hidden)
      .map((d) => ({
        targetType: 'discussion' as const,
        targetId: d.id,
        targetTitle: d.title,
        label: `Discussion: ${d.title}`,
      }));
    return [...events, ...teams, ...discussions];
  }, [store.events, store.teams, store.discussions]);

  const initialKey = useMemo(() => {
    if (paramType && paramId) {
      return `${paramType}:${paramId}`;
    }
    return selectableTargets[0]
      ? `${selectableTargets[0].targetType}:${selectableTargets[0].targetId}`
      : '';
  }, [paramType, paramId, selectableTargets]);

  const [selectedKey, setSelectedKey] = useState(initialKey);
  const [reason, setReason] = useState(REASONS[0]);
  const [notes, setNotes] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<{ caseRef: string; duplicate: boolean } | null>(null);

  const selectedTarget = useMemo(() => {
    const found = selectableTargets.find((t) => `${t.targetType}:${t.targetId}` === selectedKey);
    if (found) return found;
    if (paramType && paramId) {
      return {
        targetType: paramType,
        targetId: paramId,
        targetTitle: paramTitle || paramId,
        label: `${paramType}: ${paramTitle || paramId}`,
      };
    }
    return selectableTargets[0];
  }, [selectableTargets, selectedKey, paramType, paramId, paramTitle]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTarget) return;
    setErrorMsg('');
    setBusy(true);
    const fullReason = notes.trim() ? `${reason} — ${notes.trim()}` : reason;
    const res = await submitReport({
      targetType: selectedTarget.targetType,
      targetId: selectedTarget.targetId,
      targetTitle: selectedTarget.targetTitle,
      reason: fullReason,
      evidenceUrl,
    });
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not file report.');
      return;
    }
    if (res.caseRef) {
      setResult({ caseRef: res.caseRef, duplicate: Boolean(res.duplicate) });
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-5 sm:px-8 py-8 lg:py-12 flex flex-col gap-8">
      <div className="border-b border-light-on-surface pb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <span className="font-mono text-mono-sm text-light-primary uppercase">
            SAFETY &amp; LISTING ACCURACY
          </span>
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Report suspect listing
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
            Your identity stays private from the listing owner. Duplicate reports on an open case attach once.
          </p>
        </div>
        <Link
          to="/explore"
          className="px-4 min-h-[44px] inline-flex items-center border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md hover:border-light-on-surface"
        >
          Back to Explore
        </Link>
      </div>

      {!currentUser ? (
        <section className="bg-light-surface-container-lowest border border-light-on-surface p-6 sm:p-8 flex flex-col gap-5">
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            Sign in required to submit a report
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
            Signed-in student accounts prevent automated spam while keeping your identity hidden from the subject.
          </p>
          <Link
            to={`/auth?returnTo=${encodeURIComponent('/report')}`}
            className="self-start px-5 min-h-[44px] inline-flex items-center bg-light-primary text-light-on-primary font-label text-label-md"
          >
            Sign in to continue
          </Link>
        </section>
      ) : result ? (
        <section
          role="status"
          className="bg-light-surface-container-lowest border-2 border-light-primary p-6 sm:p-8 flex flex-col gap-5"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="px-3 py-1 bg-success-container text-on-success-container font-mono text-mono-sm uppercase">
              {result.duplicate ? 'ATTACHED TO OPEN CASE' : 'CASE OPENED'}
            </span>
            <span className="font-mono text-mono-md font-semibold text-light-primary">
              {result.caseRef}
            </span>
          </div>
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Report recorded under {result.caseRef}
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
            {result.duplicate
              ? `An open investigation already exists for "${selectedTarget?.targetTitle}". Your report was attached once to ${result.caseRef} without creating a duplicate queue entry.`
              : `Reviewers will inspect the official source for "${selectedTarget?.targetTitle}". Your reporter identity remains hidden from the subject.`}
          </p>
          <div className="flex flex-wrap gap-3 pt-4 border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setNotes('');
                setEvidenceUrl('');
              }}
              className="px-5 min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md hover:border-light-on-surface"
            >
              File another report
            </button>
            <Link
              to="/explore"
              className="px-5 min-h-[44px] inline-flex items-center bg-light-primary text-light-on-primary font-label text-label-md"
            >
              Return to Explore
            </Link>
          </div>
        </section>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-light-surface-container-lowest border border-light-on-surface p-6 sm:p-8 flex flex-col gap-5"
        >
          {errorMsg && (
            <div
              role="alert"
              className="border border-light-error bg-light-error-container text-light-on-error-container p-4 font-body text-body-sm"
            >
              {errorMsg}
            </div>
          )}

          <label className="flex flex-col gap-2">
            <span className="font-label text-label-md">Listing or content to report</span>
            <select
              value={selectedKey}
              onChange={(e) => setSelectedKey(e.target.value)}
              className="w-full px-3 min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest rounded-none font-body text-body-md"
            >
              {selectableTargets.map((t) => (
                <option key={`${t.targetType}:${t.targetId}`} value={`${t.targetType}:${t.targetId}`}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-2">
            <span className="font-label text-label-md">Reason (required)</span>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest rounded-none font-body text-body-md"
            >
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-2">
            <span className="font-label text-label-md">What needs correction? (optional)</span>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="E.g., Organizer portal shows registration extended to 15 Dec 23:59 IST."
              className="w-full p-3 border border-light-outline-variant bg-light-surface-container-lowest rounded-none font-body text-body-md"
            />
          </label>

          <label className="flex flex-col gap-2">
            <span className="font-label text-label-md">Official source URL or evidence (HTTPS optional)</span>
            <input
              type="url"
              value={evidenceUrl}
              onChange={(e) => setEvidenceUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest rounded-none font-mono text-mono-md"
            />
          </label>

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors mt-1"
          >
            {busy ? 'Submitting report...' : 'Submit report & get case reference'}
          </button>
        </form>
      )}
    </div>
  );
};
