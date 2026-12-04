import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useAppStore } from "../context/AppContext";
import {
  decideNativeEntry,
  hostUpdateEventLifecycle,
  saveOrPublishHostEvent,
  submitHostApprovalRequest,
} from "../store/hackaddaStore";
import type { EventMode } from "../types/hackadda";

function localDate(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
type HostTab = "entries" | "event" | "announcements" | "approval";

export const HostDashboardPage: React.FC = () => {
  const { store, currentUser } = useAppStore();
  const [activeTab, setActiveTab] = useState<HostTab>("entries");

  // Request approval state
  const myOrg = currentUser
    ? store.hostOrgs.find((o) => o.repMemberId === currentUser.id)
    : undefined;
  const [reqOrgName, setReqOrgName] = useState(myOrg?.name || "");
  const [reqEvidence, setReqEvidence] = useState(
    myOrg?.authorityEvidence || "",
  );
  const [reqBusy, setReqBusy] = useState(false);
  const [reqMsg, setReqMsg] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);

  // Scoped events owned by this approved org
  const orgEvents = useMemo(
    () => (myOrg ? store.events.filter((e) => e.hostOrgId === myOrg.id) : []),
    [store.events, myOrg],
  );

  // Entries tab state
  const [entriesEventId, setEntriesEventId] = useState<string>(
    orgEvents[0]?.id ?? "",
  );
  const [entryReasons, setEntryReasons] = useState<Record<string, string>>({});
  const [entryBusyId, setEntryBusyId] = useState<string | null>(null);
  const [entryNotice, setEntryNotice] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);

  // Event Editor tab state
  const [editingEventId, setEditingEventId] = useState<string>("");
  const [evTitle, setEvTitle] = useState("");
  const [evMode, setEvMode] = useState<EventMode>("Hybrid");
  const [evCity, setEvCity] = useState("Pune");
  const [evRegMode, setEvRegMode] = useState<"external" | "native">("native");
  const [evSourceUrl, setEvSourceUrl] = useState(
    "https://ditpune.edu.in/hackathon",
  );
  const [evRegUrl, setEvRegUrl] = useState(
    "https://ditpune.edu.in/hackathon/register",
  );
  const [evCloseDisplay, setEvCloseDisplay] = useState("");
  const [evEndIso, setEvEndIso] = useState("");
  const [evDatesDisplay, setEvDatesDisplay] = useState("");
  const [evMinSize, setEvMinSize] = useState(2);
  const [evMaxSize, setEvMaxSize] = useState(4);
  const [evDesc, setEvDesc] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [editorBusy, setEditorBusy] = useState(false);
  const [editorFeedback, setEditorFeedback] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);

  // Announcements & Lifecycle state
  const [annEventId, setAnnEventId] = useState<string>(orgEvents[0]?.id ?? "");
  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [revisedDates, setRevisedDates] = useState("");
  const [annBusy, setAnnBusy] = useState(false);
  const [annFeedback, setAnnFeedback] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);
  const [confirmLifecycle, setConfirmLifecycle] = useState<
    "postpone" | "cancel" | null
  >(null);

  if (!currentUser) {
    return (
      <div className="max-w-xl mx-auto px-5 sm:px-8 py-12">
        <div className="bg-light-surface-container-lowest border border-light-on-surface p-6 sm:p-8 flex flex-col gap-5">
          <span className="font-mono text-mono-sm text-light-primary uppercase">
            ORGANIZER PORTAL
          </span>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Sign in to check host approval
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
            Organizer tools are available to verified representatives after
            Operations confirms college or club authority.
          </p>
          <Link
            to={`/auth?returnTo=${encodeURIComponent("/host")}`}
            className="self-start px-5 min-h-[44px] inline-flex items-center bg-light-primary text-light-on-primary font-label text-label-md"
          >
            Sign in to Host Portal
          </Link>
        </div>
      </div>
    );
  }

  async function handleRequestApproval(e: React.FormEvent) {
    e.preventDefault();
    setReqMsg(null);
    setReqBusy(true);
    const res = await submitHostApprovalRequest(reqOrgName, reqEvidence);
    setReqBusy(false);
    if (!res.ok) {
      setReqMsg({
        kind: "err",
        text: res.error || "Could not submit request.",
      });
      return;
    }
    setReqMsg({
      kind: "ok",
      text: "Approval request recorded and queued for Operations verification.",
    });
  }

  // CRITICAL: Unapproved users see their approval status ONLY.
  if (!myOrg || myOrg.status !== "approved") {
    return (
      <div className="max-w-2xl mx-auto px-5 sm:px-8 py-10 lg:py-12 flex flex-col gap-8">
        <div className="border-b border-light-on-surface pb-6 flex flex-col gap-1.5">
          <span className="font-mono text-mono-sm text-light-primary uppercase">
            ORGANIZER AUTHORITY STATUS
          </span>
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Host Approval Required
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
            Event publishing, announcements, and entry management remain locked
            until Operations approves your organization grant.
          </p>
        </div>

        {myOrg && (
          <section className="bg-light-surface-container-lowest border border-light-on-surface p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                {myOrg.name}
              </h2>
              <span
                className={`px-3 py-1 font-mono text-mono-sm uppercase ${
                  myOrg.status === "pending"
                    ? "bg-warning-container text-on-warning-container"
                    : "bg-light-error-container text-light-on-error-container"
                }`}
              >
                {myOrg.status}
              </span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
              {myOrg.statusReason}
            </p>
            <p className="font-mono text-mono-sm text-light-outline">
              Evidence: {myOrg.authorityEvidence} · Updated{" "}
              {myOrg.updatedAtDisplay}
            </p>
          </section>
        )}

        <form
          onSubmit={handleRequestApproval}
          className="bg-light-surface-container-lowest border border-light-outline-variant p-6 sm:p-8 flex flex-col gap-5"
        >
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            {myOrg
              ? "Update & resubmit authority evidence"
              : "Request organizer approval"}
          </h2>
          {reqMsg && (
            <div
              role={reqMsg.kind === "err" ? "alert" : "status"}
              className={`p-4 border font-body text-body-sm ${
                reqMsg.kind === "err"
                  ? "border-light-error bg-light-error-container text-light-on-error-container"
                  : "border-light-primary bg-light-secondary-container text-light-on-secondary-container"
              }`}
            >
              {reqMsg.text}
            </div>
          )}
          <label className="flex flex-col gap-2">
            <span className="font-label text-label-md">
              College / Club / Organization Name
            </span>
            <input
              type="text"
              required
              value={reqOrgName}
              onChange={(e) => setReqOrgName(e.target.value)}
              placeholder="e.g., DIT Pune Coding Club"
              className="px-3 min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
            />
          </label>
          <label className="flex flex-col gap-2">
            <span className="font-label text-label-md">
              Authority evidence URL (HTTPS)
            </span>
            <input
              type="url"
              required
              value={reqEvidence}
              onChange={(e) => setReqEvidence(e.target.value)}
              placeholder="https://college.edu.in/clubs/authorization"
              className="px-3 min-h-[44px] border border-light-outline-variant rounded-none font-mono text-mono-md"
            />
          </label>
          <button
            type="submit"
            disabled={reqBusy}
            className="self-start px-6 min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-md"
          >
            {reqBusy ? "Submitting..." : "Submit approval request"}
          </button>
        </form>
      </div>
    );
  }

  const activeEntriesEvent =
    orgEvents.find((e) => e.id === entriesEventId) ?? orgEvents[0];
  const scopedEntries = activeEntriesEvent
    ? store.nativeRegistrations.filter(
        (r) => r.eventId === activeEntriesEvent.id,
      )
    : [];

  const activeAnnEvent =
    orgEvents.find((e) => e.id === annEventId) ?? orgEvents[0];

  function loadEventIntoEditor(evId: string) {
    const ev = orgEvents.find((e) => e.id === evId);
    if (!ev) return;
    setEditingEventId(ev.id);
    setEvTitle(ev.title);
    setEvMode(ev.mode);
    setEvCity(ev.city);
    setEvRegMode(ev.registrationMode);
    setEvSourceUrl(ev.sourceUrl);
    setEvRegUrl(ev.registrationUrl);
    setEvCloseDisplay(localDate(ev.regCloseIso));
    setEvDatesDisplay(localDate(ev.eventStartIso));
    setEvEndIso(localDate(ev.eventEndIso));
    setEvMinSize(ev.minTeamSize);
    setEvMaxSize(ev.maxTeamSize);
    setEvDesc(ev.description);
    setEditorFeedback(null);
  }

  function resetEditorForNew() {
    setEditingEventId("");
    setEvTitle("");
    setEvMode("Hybrid");
    setEvCity("Pune");
    setEvRegMode("native");
    setEvSourceUrl("https://ditpune.edu.in/events");
    setEvRegUrl("https://ditpune.edu.in/events/register");
    setEvCloseDisplay("");
    setEvDatesDisplay("");
    setEvEndIso("");
    setEvMinSize(2);
    setEvMaxSize(4);
    setEvDesc("");
    setEditorFeedback(null);
  }

  async function handleSaveEvent(publishNow: boolean) {
    setEditorFeedback(null);
    if (
      [evCloseDisplay, evDatesDisplay, evEndIso].some(
        (value) => !value || !Number.isFinite(Date.parse(value)),
      )
    ) {
      setEditorFeedback({
        kind: "err",
        text: "Choose registration close, event start and event end dates.",
      });
      return;
    }
    setEditorBusy(true);
    const res = await saveOrPublishHostEvent({
      id: editingEventId || undefined,
      title: evTitle,
      mode: evMode,
      city: evCity,
      registrationMode: evRegMode,
      registrationUrl: evRegUrl,
      sourceUrl: evSourceUrl,
      regCloseDisplay: evCloseDisplay,
      regCloseIso: new Date(evCloseDisplay).toISOString(),
      eventStartIso: new Date(evDatesDisplay).toISOString(),
      eventEndIso: new Date(evEndIso).toISOString(),
      eventDatesDisplay: evDatesDisplay,
      minTeamSize: evMinSize,
      maxTeamSize: evMaxSize,
      description: evDesc,
      publishNow,
    });
    setEditorBusy(false);
    if (!res.ok) {
      setEditorFeedback({
        kind: "err",
        text: res.error || "Could not save event.",
      });
      return;
    }
    if (res.event) {
      setEditingEventId(res.event.id);
    }
    setEditorFeedback({
      kind: "ok",
      text: publishNow
        ? "Event published live with Official source label."
        : "Draft saved.",
    });
  }

  async function handleEntryDecision(
    regId: string,
    decision: "confirmed" | "declined",
  ) {
    setEntryNotice(null);
    setEntryBusyId(regId);
    const res = await decideNativeEntry(
      regId,
      decision,
      entryReasons[regId] || "",
    );
    setEntryBusyId(null);
    if (!res.ok) {
      setEntryNotice({
        kind: "err",
        text: res.error || "Could not update entry.",
      });
      return;
    }
    setEntryReasons((prev) => ({ ...prev, [regId]: "" }));
    setEntryNotice({
      kind: "ok",
      text: `Entry marked ${decision.toUpperCase()}.`,
    });
  }

  async function handleLifecycleSubmit(
    action: "announce" | "postpone" | "cancel",
  ) {
    if (!activeAnnEvent) return;
    setAnnFeedback(null);
    setAnnBusy(true);
    const res = await hostUpdateEventLifecycle({
      eventId: activeAnnEvent.id,
      action,
      title: annTitle,
      body: annBody,
      revisedDates: action === "postpone" ? revisedDates : undefined,
    });
    setAnnBusy(false);
    setConfirmLifecycle(null);
    if (!res.ok) {
      setAnnFeedback({ kind: "err", text: res.error || "Update failed." });
      return;
    }
    setAnnTitle("");
    setAnnBody("");
    setRevisedDates("");
    setAnnFeedback({
      kind: "ok",
      text:
        action === "announce"
          ? "Announcement published on event page."
          : action === "postpone"
            ? "Event marked postponed and announcements updated."
            : "Event cancelled, new entries closed, and teams notified.",
    });
  }

  return (
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-8 lg:py-12 flex flex-col gap-8 lg:gap-10">
      {/* Header */}
      <div className="border-b border-light-on-surface pb-6 flex flex-wrap items-end justify-between gap-5">
        <div className="flex flex-col gap-1.5">
          <span className="self-start px-2.5 py-1 bg-success-container text-on-success-container font-mono text-mono-sm uppercase">
            VERIFIED HOST · {myOrg.name}
          </span>
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Host Control Panel
          </h1>
        </div>
        <div className="flex flex-wrap gap-2" role="tablist">
          {(
            [
              ["entries", "Entries"],
              ["event", "Event"],
              ["announcements", "Announcements"],
              ["approval", "Approval"],
            ] as [HostTab, string][]
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              type="button"
              role="tab"
              aria-selected={activeTab === tabKey}
              onClick={() => setActiveTab(tabKey)}
              className={`px-5 min-h-[44px] font-label text-label-md border ${
                activeTab === tabKey
                  ? "bg-light-primary text-light-on-primary border-light-primary"
                  : "bg-light-surface-container-lowest border-light-outline-variant hover:border-light-on-surface"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: ENTRIES */}
      {activeTab === "entries" && (
        <section className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Direct Entries ({scopedEntries.length})
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Scoped exclusively to events published by {myOrg.name}.
              </p>
            </div>
            {orgEvents.length > 0 && (
              <select
                aria-label="Select hosted event"
                value={activeEntriesEvent?.id ?? ""}
                onChange={(e) => setEntriesEventId(e.target.value)}
                className="px-3 min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest rounded-none font-body text-body-md"
              >
                {orgEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} ({ev.registrationMode.toUpperCase()})
                  </option>
                ))}
              </select>
            )}
          </div>

          {entryNotice && (
            <div
              role={entryNotice.kind === "err" ? "alert" : "status"}
              className={`p-4 border font-body text-body-sm ${
                entryNotice.kind === "err"
                  ? "border-light-error bg-light-error-container text-light-on-error-container"
                  : "border-light-primary bg-light-secondary-container text-light-on-secondary-container"
              }`}
            >
              {entryNotice.text}
            </div>
          )}

          {!activeEntriesEvent ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant p-8 font-body text-body-md text-light-on-surface-variant">
              No hosted events yet. Open the Event tab to draft or publish your
              first event.
            </div>
          ) : activeEntriesEvent.registrationMode === "external" ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant p-8 font-body text-body-md text-light-on-surface-variant">
              &ldquo;{activeEntriesEvent.title}&rdquo; uses external
              registration ({activeEntriesEvent.registrationUrl}). Direct
              entries are disabled in external handoff mode.
            </div>
          ) : scopedEntries.length === 0 ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant p-8 font-body text-body-md text-light-on-surface-variant">
              No direct entries submitted yet for &ldquo;
              {activeEntriesEvent.title}&rdquo;.
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {scopedEntries.map((reg) => (
                <article
                  key={reg.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-mono-sm">
                        <span className="text-light-primary font-semibold">
                          {reg.confirmationRef}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 uppercase ${
                            reg.status === "confirmed"
                              ? "bg-success-container text-on-success-container"
                              : reg.status === "submitted"
                                ? "bg-warning-container text-on-warning-container"
                                : "bg-light-error-container text-light-on-error-container"
                          }`}
                        >
                          {reg.status}
                        </span>
                      </div>
                      <h3 className="font-headline text-headline-sm text-light-on-surface mt-1">
                        {reg.entrantName}
                      </h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        Roster ({reg.memberNames.length}):{" "}
                        {reg.memberNames.join(", ")} · Consent recorded
                      </p>
                    </div>
                    <span className="font-mono text-mono-sm text-light-outline">
                      {reg.submittedAtDisplay}
                    </span>
                  </div>

                  {reg.decisionReason && (
                    <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                      Decision reason: {reg.decisionReason}
                    </p>
                  )}

                  {reg.status === "submitted" && (
                    <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-light-outline-variant">
                      <input
                        type="text"
                        value={entryReasons[reg.id] || ""}
                        onChange={(e) =>
                          setEntryReasons((prev) => ({
                            ...prev,
                            [reg.id]: e.target.value,
                          }))
                        }
                        placeholder="Decision note (required)"
                        className="flex-1 min-w-[200px] px-3 min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                      />
                      <button
                        type="button"
                        disabled={entryBusyId === reg.id}
                        onClick={() => handleEntryDecision(reg.id, "confirmed")}
                        className="px-5 min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-md"
                      >
                        Confirm entry
                      </button>
                      <button
                        type="button"
                        disabled={entryBusyId === reg.id}
                        onClick={() => handleEntryDecision(reg.id, "declined")}
                        className="px-5 min-h-[44px] border border-light-error text-light-error font-label text-label-md"
                      >
                        Decline
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: EVENT DRAFT / PREVIEW / PUBLISH */}
      {activeTab === "event" && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Your Events ({orgEvents.length})
              </h2>
              <button
                type="button"
                onClick={resetEditorForNew}
                className="px-4 min-h-[44px] border border-light-on-surface font-label text-label-md hover:bg-light-surface-container-low"
              >
                + New draft
              </button>
            </div>
            <div className="flex flex-col gap-3">
              {orgEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between font-mono text-mono-sm">
                    <span className="text-light-primary uppercase">
                      {ev.status}
                    </span>
                    <span>{ev.registrationMode.toUpperCase()}</span>
                  </div>
                  <p className="font-title text-title-md text-light-on-surface">
                    {ev.title}
                  </p>
                  <div className="flex gap-4 pt-1">
                    <button
                      type="button"
                      onClick={() => loadEventIntoEditor(ev.id)}
                      className="font-label text-label-md text-light-primary underline"
                    >
                      Edit
                    </button>
                    {ev.status !== "draft" && (
                      <Link
                        to={`/events/${ev.id}`}
                        className="font-label text-label-md text-light-on-surface-variant underline"
                      >
                        Open public page
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8 bg-light-surface-container-lowest border border-light-on-surface p-6 lg:p-8 flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-light-outline-variant pb-4">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                {editingEventId ? "Edit Hosted Event" : "Create Draft Event"}
              </h2>
              <button
                type="button"
                onClick={() => setPreviewOpen((p) => !p)}
                className="px-4 min-h-[44px] border border-light-outline-variant font-label text-label-md hover:border-light-on-surface"
              >
                {previewOpen ? "Back to editor" : "Preview listing"}
              </button>
            </div>

            {editorFeedback && (
              <div
                role={editorFeedback.kind === "err" ? "alert" : "status"}
                className={`p-4 border font-body text-body-sm ${
                  editorFeedback.kind === "err"
                    ? "border-light-error bg-light-error-container text-light-on-error-container"
                    : "border-light-primary bg-light-secondary-container text-light-on-secondary-container"
                }`}
              >
                {editorFeedback.text}
              </div>
            )}

            {previewOpen ? (
              <div className="border border-light-outline-variant p-6 bg-light-surface-container-low flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-2 font-mono text-mono-sm">
                  <span className="px-2.5 py-0.5 bg-light-primary text-light-on-primary uppercase">
                    OFFICIAL
                  </span>
                  <span>
                    {evMode} · {evCity || "Online"}
                  </span>
                  <span>
                    ·{" "}
                    {evRegMode === "native"
                      ? "DIRECT ENTRY"
                      : "EXTERNAL PORTAL"}
                  </span>
                </div>
                <h3 className="font-headline text-headline-md text-light-on-surface">
                  {evTitle || "Untitled Draft Event"}
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
                  {evDesc || "Add an event description before publishing."}
                </p>
                <div className="font-mono text-mono-sm text-light-on-surface pt-3 border-t border-light-outline-variant">
                  Closes: {evCloseDisplay} · Dates: {evDatesDisplay} · Team
                  size: {evMinSize}–{evMaxSize}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">Event title</span>
                  <input
                    type="text"
                    value={evTitle}
                    onChange={(e) => setEvTitle(e.target.value)}
                    placeholder="e.g., DIT Pune Winter Sprint 2027"
                    className="px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Mode</span>
                    <select
                      value={evMode}
                      onChange={(e) => setEvMode(e.target.value as EventMode)}
                      className="px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                    >
                      <option value="Hybrid">Hybrid</option>
                      <option value="In-person">In-person</option>
                      <option value="Online">Online</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">
                      City / Venue
                    </span>
                    <input
                      type="text"
                      value={evCity}
                      onChange={(e) => setEvCity(e.target.value)}
                      className="px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">
                      Registration route
                    </span>
                    <select
                      value={evRegMode}
                      onChange={(e) =>
                        setEvRegMode(e.target.value as "external" | "native")
                      }
                      className="px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                    >
                      <option value="native">Direct entry on HackAdda</option>
                      <option value="external">External official portal</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">
                      Official source URL (HTTPS)
                    </span>
                    <input
                      type="url"
                      value={evSourceUrl}
                      onChange={(e) => setEvSourceUrl(e.target.value)}
                      className="px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-mono text-mono-sm"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">
                      Registration URL (HTTPS)
                    </span>
                    <input
                      type="url"
                      value={evRegUrl}
                      onChange={(e) => setEvRegUrl(e.target.value)}
                      className="px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-mono text-mono-sm"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">
                      Reg close (IST)
                    </span>
                    <input
                      type="datetime-local"
                      value={evCloseDisplay}
                      onChange={(e) => setEvCloseDisplay(e.target.value)}
                      className="px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-mono text-mono-sm"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">
                      Event dates
                    </span>
                    <input
                      type="datetime-local"
                      value={evDatesDisplay}
                      onChange={(e) => setEvDatesDisplay(e.target.value)}
                      className="px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-mono text-mono-sm"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">
                      Event ends (local time)
                    </span>
                    <input
                      type="datetime-local"
                      value={evEndIso}
                      onChange={(e) => setEvEndIso(e.target.value)}
                      className="px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-mono text-mono-sm"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Min team</span>
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={evMinSize}
                      onChange={(e) => setEvMinSize(Number(e.target.value))}
                      className="px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-mono text-mono-md"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Max team</span>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={evMaxSize}
                      onChange={(e) => setEvMaxSize(Number(e.target.value))}
                      className="px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-mono text-mono-md"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">Description</span>
                  <textarea
                    rows={3}
                    value={evDesc}
                    onChange={(e) => setEvDesc(e.target.value)}
                    placeholder="Competition format, rules, and campus logistics."
                    className="p-gutter-sm border border-light-outline-variant rounded-none font-body text-body-md"
                  />
                </label>

                <div className="flex flex-wrap gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                  <button
                    type="button"
                    disabled={editorBusy}
                    onClick={() => handleSaveEvent(false)}
                    className="px-gutter-md min-h-[44px] border border-light-on-surface font-label text-label-md hover:bg-light-surface-container-low"
                  >
                    Save draft
                  </button>
                  <button
                    type="button"
                    disabled={editorBusy}
                    onClick={() => handleSaveEvent(true)}
                    className="px-gutter-md min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-md"
                  >
                    {editorBusy ? "Saving..." : "Publish event live"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 3: ANNOUNCEMENTS & SCHEDULE UPDATES */}
      {activeTab === "announcements" && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-6 bg-light-surface-container-lowest border border-light-on-surface p-6 lg:p-8 flex flex-col gap-5">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Publish Update, Postpone, or Cancel
            </h2>
            {annFeedback && (
              <div
                role={annFeedback.kind === "err" ? "alert" : "status"}
                className={`p-4 border font-body text-body-sm ${
                  annFeedback.kind === "err"
                    ? "border-light-error bg-light-error-container text-light-on-error-container"
                    : "border-light-primary bg-light-secondary-container text-light-on-secondary-container"
                }`}
              >
                {annFeedback.text}
              </div>
            )}

            {activeAnnEvent ? (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md">
                    Target hosted event
                  </span>
                  <select
                    value={activeAnnEvent.id}
                    onChange={(e) => setAnnEventId(e.target.value)}
                    className="px-3 min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                  >
                    {orgEvents.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title} ({ev.status.toUpperCase()})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md">
                    Announcement title *
                  </span>
                  <input
                    type="text"
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder="e.g., Venue moved to Auditorium Hall B"
                    className="px-3 min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md">Details *</span>
                  <textarea
                    rows={3}
                    value={annBody}
                    onChange={(e) => setAnnBody(e.target.value)}
                    placeholder="Explain the update for savers, teams, and entrants."
                    className="p-3 border border-light-outline-variant rounded-none font-body text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md">
                    Revised dates (if postponing; leave blank for Dates Pending)
                  </span>
                  <input
                    type="text"
                    value={revisedDates}
                    onChange={(e) => setRevisedDates(e.target.value)}
                    placeholder="e.g., 24–25 Jan 2027"
                    className="px-3 min-h-[44px] border border-light-outline-variant rounded-none font-mono text-mono-md"
                  />
                </label>

                <div className="flex flex-wrap gap-3 pt-4 border-t border-light-outline-variant">
                  <button
                    type="button"
                    disabled={annBusy}
                    onClick={() => handleLifecycleSubmit("announce")}
                    className="px-5 min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-md"
                  >
                    Post announcement
                  </button>
                  <button
                    type="button"
                    disabled={annBusy}
                    onClick={() => setConfirmLifecycle("postpone")}
                    className="px-5 min-h-[44px] border border-warning text-warning font-label text-label-md"
                  >
                    Postpone event
                  </button>
                  <button
                    type="button"
                    disabled={annBusy}
                    onClick={() => setConfirmLifecycle("cancel")}
                    className="px-5 min-h-[44px] border border-light-error text-light-error font-label text-label-md"
                  >
                    Cancel event
                  </button>
                </div>
              </>
            ) : (
              <p className="font-body text-body-md text-light-on-surface-variant">
                Publish an event first to send announcements.
              </p>
            )}
          </div>

          <div className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <h3 className="font-headline text-headline-sm text-light-on-surface border-b border-light-outline-variant pb-3">
              Announcement History
            </h3>
            {activeAnnEvent && activeAnnEvent.announcements.length > 0 ? (
              <div className="divide-y divide-light-outline-variant">
                {activeAnnEvent.announcements.map((a) => (
                  <div
                    key={a.id}
                    className="py-4 first:pt-1 last:pb-1 flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between font-mono text-mono-sm">
                      <span className="uppercase text-light-primary">
                        {a.kind}
                      </span>
                      <span className="text-light-outline">
                        {a.publishedAtIst}
                      </span>
                    </div>
                    <p className="font-title text-title-md text-light-on-surface">
                      {a.title}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                      {a.body}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                No announcements posted yet for this event.
              </p>
            )}
          </div>
        </section>
      )}

      {/* TAB 4: APPROVAL RECORD */}
      {activeTab === "approval" && (
        <section className="max-w-2xl bg-light-surface-container-lowest border border-light-on-surface p-6 sm:p-8 flex flex-col gap-6">
          <div className="flex items-center justify-between gap-4 border-b border-light-outline-variant pb-4">
            <div className="flex flex-col gap-1">
              <span className="font-mono text-mono-sm text-light-primary uppercase">
                VERIFIED GRANT RECORD
              </span>
              <h2 className="font-headline text-headline-md text-light-on-surface">
                {myOrg.name}
              </h2>
            </div>
            <span className="px-3 py-1 bg-success-container text-on-success-container font-mono text-mono-sm uppercase">
              {myOrg.status}
            </span>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-5 font-body text-body-md">
            <div>
              <dt className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                Representative
              </dt>
              <dd className="text-light-on-surface mt-1">
                {myOrg.repName} ({myOrg.repEmail})
              </dd>
            </div>
            <div>
              <dt className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                Last reviewed
              </dt>
              <dd className="text-light-on-surface mt-1">
                {myOrg.updatedAtDisplay}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                Authority evidence
              </dt>
              <dd className="font-mono text-mono-sm text-light-on-surface mt-1 break-all">
                {myOrg.authorityEvidence}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                Verification note
              </dt>
              <dd className="text-light-on-surface mt-1 leading-relaxed">
                {myOrg.statusReason}
              </dd>
            </div>
          </dl>
        </section>
      )}

      <ConfirmDialog
        open={confirmLifecycle === "postpone"}
        title="Confirm event postponement?"
        description={
          revisedDates.trim()
            ? `This marks "${activeAnnEvent?.title}" as Postponed with revised dates (${revisedDates.trim()}) and pauses active team recruitment.`
            : `No revised dates entered: "${activeAnnEvent?.title}" will display Dates Pending and pause registration and team recruitment until dates are revalidated.`
        }
        confirmLabel="Postpone event"
        loading={annBusy}
        onCancel={() => setConfirmLifecycle(null)}
        onConfirm={() => handleLifecycleSubmit("postpone")}
      />

      <ConfirmDialog
        open={confirmLifecycle === "cancel"}
        title="Cancel this competition?"
        description={`Cancelling "${activeAnnEvent?.title}" freezes all team recruitment, closes pending join requests, closes direct entries, and keeps the cancellation banner visible on saved dashboards.`}
        confirmLabel="Confirm cancellation"
        destructive
        loading={annBusy}
        onCancel={() => setConfirmLifecycle(null)}
        onConfirm={() => handleLifecycleSubmit("cancel")}
      />
    </div>
  );
};
