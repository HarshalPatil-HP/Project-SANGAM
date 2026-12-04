import React, { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { SeatMatrix } from "../components/SeatMatrix";
import { useAppStore } from "../context/AppContext";
import {
  getTeamRemainingSeats,
  isCutoffPassed,
  submitNativeEntry,
  toggleSaveEvent,
  consentToTeamEntry,
} from "../store/hackaddaStore";

export const EventDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { store, currentUser } = useAppStore();
  const navigate = useNavigate();

  const ev = store.events.find((e) => e.id === id);
  const [copied, setCopied] = useState(false);
  const [savingBookmark, setSavingBookmark] = useState(false);

  // Native registration form state (when event uses native entry)
  const [entrantType, setEntrantType] = useState<"individual" | "team">(
    "individual",
  );
  const [selectedTeamId, setSelectedTeamId] = useState("");
  const [consentChecked, setConsentChecked] = useState(false);
  const [regBusy, setRegBusy] = useState(false);
  const [regMessage, setRegMessage] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);

  if (!ev || ev.status === "hidden" || ev.status === "draft") {
    return (
      <div className="max-w-[1360px] mx-auto px-gutter-md lg:px-page-margin py-gutter-xl">
        <div className="border-2 border-light-error bg-light-error-container p-gutter-lg max-w-xl flex flex-col gap-gutter-md">
          <h1 className="font-headline text-headline-md text-light-on-error-container">
            Event listing unavailable
          </h1>
          <p className="font-body text-body-md text-light-on-error-container">
            This hackathon listing does not exist or has been hidden pending
            moderation review.
          </p>
          <Link
            to="/explore"
            className="self-start px-gutter-md min-h-[44px] inline-flex items-center bg-light-error text-light-on-error font-label text-label-md"
          >
            Back to Explore
          </Link>
        </div>
      </div>
    );
  }

  const savedIds = currentUser
    ? (store.savedEventIdsByMember[currentUser.id] ?? [])
    : [];
  const isSaved = savedIds.includes(ev.id);

  const eventTeams = store.teams.filter(
    (t) => t.eventId === ev.id && t.status !== "archived",
  );
  const openTeams = eventTeams.filter(
    (t) =>
      t.status === "recruiting" &&
      getTeamRemainingSeats(t) > 0 &&
      t.openings.some((o) => o.status === "open"),
  );

  const myLedTeamsForEvent = currentUser
    ? eventTeams.filter((t) => t.leaderId === currentUser.id)
    : [];
  const myEventTeam = currentUser
    ? eventTeams.find((team) =>
        team.members.some((member) => member.memberId === currentUser.id),
      )
    : undefined;

  const myNativeReg = currentUser
    ? store.nativeRegistrations.find(
        (r) =>
          r.eventId === ev.id &&
          r.entrantMemberId === currentUser.id &&
          r.status !== "withdrawn",
      )
    : undefined;

  const isRegClosed =
    ev.status === "closed" ||
    ev.status === "completed" ||
    ev.status === "cancelled" ||
    ev.status === "postponed" ||
    isCutoffPassed(ev.regCloseIso);

  const handleSaveToggle = async () => {
    if (!currentUser) {
      navigate(`/auth?returnTo=/events/${ev.id}`);
      return;
    }
    setSavingBookmark(true);
    await toggleSaveEvent(ev.id);
    setSavingBookmark(false);
  };

  const handleCopyLink = () => {
    const url = window.location.href;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleNativeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      navigate(`/auth?returnTo=/events/${ev.id}`);
      return;
    }
    setRegBusy(true);
    setRegMessage(null);
    const res = await submitNativeEntry({
      eventId: ev.id,
      entrantType,
      teamId:
        entrantType === "team"
          ? selectedTeamId || myLedTeamsForEvent[0]?.id
          : undefined,
      consentConfirmed: consentChecked,
    });
    setRegBusy(false);
    if (!res.ok) {
      setRegMessage({
        kind: "err",
        text: res.error || "Could not submit registration.",
      });
    } else {
      setRegMessage({
        kind: "ok",
        text: `Direct entry submitted! Confirmation reference: ${res.confirmationRef}`,
      });
    }
  };

  return (
    <div className="max-w-[1280px] w-full mx-auto px-5 sm:px-8 py-8 lg:py-12 flex flex-col gap-8 lg:gap-10">
      {myEventTeam && ev.registrationMode === "native" && !isRegClosed && (
        <button
          type="button"
          disabled={regBusy}
          className="px-5 min-h-[44px] border border-light-primary text-light-primary font-label text-label-md"
          onClick={async () => {
            setRegBusy(true);
            const result = await consentToTeamEntry(myEventTeam.id);
            setRegMessage({
              kind: result.ok ? "ok" : "err",
              text: result.ok
                ? "Your consent is recorded for the current roster."
                : result.error || "Could not record consent.",
            });
            setRegBusy(false);
          }}
        >
          Record my consent for {myEventTeam.name}
        </button>
      )}
      {/* Contextual Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-light-outline-variant pb-4">
        <div className="flex items-center gap-gutter-md">
          <Link
            to="/explore"
            className="inline-flex items-center gap-1 px-gutter-sm min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-on-surface font-label text-label-md"
          >
            <span
              className="material-symbols-outlined text-[18px]"
              aria-hidden="true"
            >
              arrow_back
            </span>
            <span>Back to Explore</span>
          </Link>
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            {ev.code}
          </span>
        </div>

        <Link
          to={`/teams?event=${ev.id}`}
          className="font-label text-label-md text-light-primary hover:underline min-h-[44px] inline-flex items-center"
        >
          View all teams for this event →
        </Link>
      </div>

      {/* Status Banners */}
      {ev.correctionNote && (
        <div
          role="status"
          className="border border-light-primary bg-light-secondary-container p-gutter-md flex items-center gap-gutter-sm"
        >
          <span
            className="material-symbols-outlined text-[20px] text-light-on-secondary-container"
            aria-hidden="true"
          >
            fact_check
          </span>
          <p className="font-body text-body-md text-light-on-secondary-container">
            {ev.correctionNote}
          </p>
        </div>
      )}

      {(ev.status === "closed" ||
        (ev.status === "published" && isCutoffPassed(ev.regCloseIso))) && (
        <div
          role="status"
          className="border border-light-error bg-light-error-container p-gutter-md flex items-center gap-gutter-sm"
        >
          <span
            className="material-symbols-outlined text-[20px] text-light-on-error-container"
            aria-hidden="true"
          >
            lock
          </span>
          <p className="font-body text-body-md text-light-on-error-container">
            <strong>Registration closed</strong> at {ev.regCloseDisplay}.
            Registration and new team requests are locked.
          </p>
        </div>
      )}

      {ev.status === "postponed" && (
        <div
          role="status"
          className="border border-warning bg-warning-container p-gutter-md flex items-center gap-gutter-sm"
        >
          <span
            className="material-symbols-outlined text-[20px] text-on-warning-container"
            aria-hidden="true"
          >
            event_repeat
          </span>
          <p className="font-body text-body-md text-on-warning-container">
            <strong>
              Postponed{ev.datesPending ? " — dates pending." : "."}
            </strong>{" "}
            Host suspended registration and team recruitment until revised IST
            dates are confirmed.
          </p>
        </div>
      )}

      {ev.status === "cancelled" && (
        <div
          role="status"
          className="border-2 border-light-error bg-light-error-container p-gutter-md flex items-center gap-gutter-sm"
        >
          <span
            className="material-symbols-outlined text-[20px] text-light-on-error-container"
            aria-hidden="true"
          >
            cancel
          </span>
          <p className="font-body text-body-md text-light-on-error-container">
            <strong>Event cancelled by organizer.</strong> All pending requests
            are closed and recruitment is frozen. Historical record preserved.
          </p>
        </div>
      )}

      {/* Event Header Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 border-b border-light-on-surface pb-10">
        <div className="lg:col-span-8 flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-light-surface-container text-light-on-surface border border-light-on-surface font-mono text-mono-sm uppercase">
              <span
                className="material-symbols-outlined text-[14px]"
                aria-hidden="true"
              >
                {ev.sourceLabel === "Official"
                  ? "account_balance"
                  : ev.sourceLabel === "Curated"
                    ? "verified"
                    : "group"}
              </span>
              {ev.sourceLabel.toUpperCase()} · {ev.organizer}
            </span>
            <a
              href={ev.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1 bg-light-surface-container border border-light-outline-variant font-mono text-mono-sm hover:border-light-on-surface"
            >
              SOURCE: {ev.sourceUrl.replace(/^https?:\/\//, "")}
            </a>
          </div>

          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance">
            {ev.title}
          </h1>

          <p className="font-body text-body-lg leading-relaxed text-light-on-surface-variant max-w-prose text-pretty">
            {ev.description}
          </p>

          {/* Actions: Save, Share, Report */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              disabled={savingBookmark}
              aria-pressed={isSaved}
              onClick={handleSaveToggle}
              className={`inline-flex items-center gap-1.5 px-4 min-h-[44px] border font-label text-label-md ${
                isSaved
                  ? "border-light-primary bg-light-secondary-container text-light-on-secondary-container"
                  : "border-light-outline-variant bg-light-surface-container-lowest hover:border-light-on-surface"
              }`}
            >
              <span
                className="material-symbols-outlined text-[18px]"
                aria-hidden="true"
              >
                {isSaved ? "bookmark" : "bookmark_border"}
              </span>
              <span>{isSaved ? "Saved" : "Save event"}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 px-4 min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-on-surface font-label text-label-md"
            >
              <span
                className="material-symbols-outlined text-[18px]"
                aria-hidden="true"
              >
                share
              </span>
              <span>{copied ? "Public link copied" : "Copy public link"}</span>
            </button>

            <Link
              to={`/report?targetType=event&targetId=${ev.id}&title=${encodeURIComponent(ev.title)}`}
              className="inline-flex items-center gap-1.5 px-4 min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-error text-light-on-surface-variant hover:text-light-error font-label text-label-md"
            >
              <span
                className="material-symbols-outlined text-[18px]"
                aria-hidden="true"
              >
                flag
              </span>
              <span>Report listing</span>
            </Link>
          </div>
        </div>

        {/* External / Native Registration & Telemetry Box */}
        <aside className="lg:col-span-4 bg-light-surface-container-lowest border border-light-on-surface p-6 flex flex-col justify-between gap-6">
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-xs">
              <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                REG. CUTOFF (IST)
              </span>
              <span className="font-mono text-mono-md text-light-on-surface font-semibold tabular-nums">
                {ev.regCloseDisplay}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-xs">
              <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                EVENT DATES
              </span>
              <span className="font-mono text-mono-md tabular-nums">
                {ev.eventDatesDisplay}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-xs">
              <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                MODE &amp; VENUE
              </span>
              <span className="font-body text-body-md font-medium">
                {ev.mode} · {ev.city}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                TEAM SIZE
              </span>
              <span className="font-mono text-mono-md tabular-nums">
                {ev.minTeamSize}–{ev.maxTeamSize} members
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant">
            {ev.registrationMode === "external" ? (
              <>
                {isRegClosed ? (
                  <button
                    type="button"
                    disabled
                    className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md min-h-[44px] bg-light-surface-container text-light-on-surface-variant border border-light-outline-variant font-label text-label-lg cursor-not-allowed"
                  >
                    <span
                      className="material-symbols-outlined text-[18px]"
                      aria-hidden="true"
                    >
                      lock
                    </span>
                    <span>
                      Registration{" "}
                      {ev.status === "published"
                        ? "CLOSED"
                        : ev.status.toUpperCase()}
                    </span>
                  </button>
                ) : (
                  <a
                    href={ev.registrationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
                  >
                    <span
                      className="material-symbols-outlined text-[18px]"
                      aria-hidden="true"
                    >
                      open_in_new
                    </span>
                    <span>
                      Register on {ev.registrationSiteName} (External)
                    </span>
                  </a>
                )}
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  External registration: joining a team on HackAdda or clicking
                  out does not record an entry into the competition.
                </p>
              </>
            ) : (
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-mono text-mono-sm text-light-primary font-semibold uppercase">
                  DIRECT REGISTRATION ENABLED
                </span>
                {myNativeReg ? (
                  <div className="p-gutter-sm bg-success-container border border-success font-body text-body-sm text-on-success-container">
                    Registered ({myNativeReg.status.toUpperCase()}) · Ref:{" "}
                    <span className="font-mono font-semibold">
                      {myNativeReg.confirmationRef}
                    </span>
                  </div>
                ) : isRegClosed || !ev.nativeIntakeOpen ? (
                  <div className="p-gutter-sm bg-light-surface-container border border-light-outline-variant font-mono text-mono-sm">
                    Direct intake closed
                  </div>
                ) : (
                  <form
                    onSubmit={handleNativeSubmit}
                    className="flex flex-col gap-gutter-xs"
                  >
                    <div className="grid grid-cols-2 gap-gutter-xs">
                      <button
                        type="button"
                        onClick={() => setEntrantType("individual")}
                        className={`min-h-[40px] font-mono text-mono-sm border ${
                          entrantType === "individual"
                            ? "bg-light-on-surface text-light-inverse-on-surface border-light-on-surface"
                            : "bg-light-surface-container-low border-light-outline-variant"
                        }`}
                      >
                        Individual
                      </button>
                      <button
                        type="button"
                        onClick={() => setEntrantType("team")}
                        className={`min-h-[40px] font-mono text-mono-sm border ${
                          entrantType === "team"
                            ? "bg-light-on-surface text-light-inverse-on-surface border-light-on-surface"
                            : "bg-light-surface-container-low border-light-outline-variant"
                        }`}
                      >
                        Team Roster
                      </button>
                    </div>
                    {entrantType === "team" && (
                      <select
                        value={
                          selectedTeamId || myLedTeamsForEvent[0]?.id || ""
                        }
                        onChange={(e) => setSelectedTeamId(e.target.value)}
                        className="w-full px-gutter-sm min-h-[40px] border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                      >
                        {myLedTeamsForEvent.length === 0 ? (
                          <option value="">No led teams for this event</option>
                        ) : (
                          myLedTeamsForEvent.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name} ({t.members.length}/{t.targetSize})
                            </option>
                          ))
                        )}
                      </select>
                    )}
                    <label className="flex items-start gap-gutter-xs font-body text-body-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={consentChecked}
                        onChange={(e) => setConsentChecked(e.target.checked)}
                        className="mt-1 rounded-none border-light-outline text-light-primary"
                      />
                      <span>
                        I confirm my consent to submit this entry. Every
                        teammate must record their consent.
                      </span>
                    </label>
                    <button
                      type="submit"
                      disabled={regBusy}
                      className="w-full min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container"
                    >
                      {regBusy ? "Submitting..." : "Submit direct registration"}
                    </button>
                    {regMessage && (
                      <p
                        className={`font-body text-body-sm ${
                          regMessage.kind === "err"
                            ? "text-light-error"
                            : "text-on-success-container"
                        }`}
                      >
                        {regMessage.text}
                      </p>
                    )}
                  </form>
                )}
              </div>
            )}
          </div>
        </aside>
      </section>

      {/* Rules, Schedule, Announcements + Related Openings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        <section className="lg:col-span-5 flex flex-col gap-6">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-md border-b border-light-outline-variant pb-3">
              Rules &amp; Eligibility
            </h2>
            <ul className="list-disc pl-5 flex flex-col gap-2 font-body text-body-md leading-relaxed text-light-on-surface">
              {ev.rules.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
              <li>Prizes: {ev.prizes}</li>
            </ul>
          </div>

          <div className="bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <h3 className="font-headline text-headline-sm border-b border-light-outline-variant pb-3">
              Schedule (IST)
            </h3>
            <div className="divide-y divide-light-outline-variant font-mono text-mono-sm">
              {ev.schedule.length === 0 ? (
                <div className="py-2 text-light-on-surface-variant">
                  No upcoming schedule items.
                </div>
              ) : (
                ev.schedule.map((s, idx) => (
                  <div key={idx} className="py-3 flex justify-between gap-4">
                    <span className="tabular-nums font-semibold">
                      {s.timeIst}
                    </span>
                    <span className="text-right text-light-on-surface-variant">
                      {s.label}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {ev.announcements.length > 0 && (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
              <h3 className="font-headline text-headline-sm border-b border-light-outline-variant pb-3">
                Host Announcements
              </h3>
              <div className="flex flex-col gap-3">
                {ev.announcements.map((ann) => (
                  <div
                    key={ann.id}
                    className="border border-light-outline-variant bg-light-surface-container-low p-4 flex flex-col gap-1"
                  >
                    <div className="flex justify-between font-mono text-mono-sm text-light-on-surface-variant">
                      <span className="uppercase">{ann.kind}</span>
                      <span>{ann.publishedAtIst}</span>
                    </div>
                    <p className="font-title text-title-md">{ann.title}</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                      {ann.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-7 flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-xs">
            <h2 className="font-headline text-headline-md">
              Open Teams for This Event ({openTeams.length})
            </h2>
            <Link
              to={`/teams?event=${ev.id}`}
              className="font-label text-label-md text-light-primary hover:underline"
            >
              Filter in Team Builder →
            </Link>
          </div>

          {isRegClosed ? (
            <div className="border border-light-outline-variant bg-light-surface-container-low p-gutter-md font-body text-body-md text-light-on-surface-variant">
              Team recruitment is locked while this event is{" "}
              {ev.status === "published" ? "past cutoff" : ev.status}.
            </div>
          ) : openTeams.length === 0 ? (
            <div className="border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col items-start gap-gutter-sm">
              <p className="font-body text-body-md text-light-on-surface-variant">
                No teams currently recruiting for this event. Start the first
                team in Leader Workspace.
              </p>
              <Link
                to="/workspace"
                className="inline-flex items-center px-gutter-md min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-md"
              >
                Create team for this event
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {openTeams.map((team) => {
                const rem = getTeamRemainingSeats(team);
                const pendingCount = store.requests.filter(
                  (r) => r.teamId === team.id && r.status === "pending",
                ).length;

                return (
                  <article
                    key={team.id}
                    className="bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col justify-between gap-5"
                  >
                    <div className="flex items-start justify-between gap-gutter-xs">
                      <div>
                        <h3 className="font-headline text-headline-sm">
                          {team.name}
                        </h3>
                        <p className="font-mono text-mono-sm text-light-on-surface-variant">
                          Closes{" "}
                          {team.openings[0]?.cutoffDisplay ??
                            ev.regCloseDisplay}
                        </p>
                      </div>
                      <span
                        className={`px-gutter-xs py-0.5 border font-mono text-mono-sm tabular-nums ${
                          rem === 1
                            ? "bg-warning-container text-on-warning-container border-warning"
                            : "bg-light-secondary-container text-light-on-secondary-container border-light-primary"
                        }`}
                      >
                        {rem === 1 ? "1 SEAT LEFT" : `${rem} SEATS OPEN`}
                      </span>
                    </div>

                    <SeatMatrix
                      team={team}
                      pendingRequestCount={pendingCount}
                      compact
                    />

                    <Link
                      to={`/teams/${team.id}`}
                      className={`w-full inline-flex items-center justify-center min-h-[44px] px-gutter-md font-label text-label-md ${
                        rem === 1
                          ? "bg-light-primary text-light-on-primary hover:bg-light-primary-container"
                          : "border border-light-on-surface bg-light-surface-container-lowest hover:bg-light-surface-container-low"
                      }`}
                    >
                      Inspect &amp; Apply
                    </Link>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
