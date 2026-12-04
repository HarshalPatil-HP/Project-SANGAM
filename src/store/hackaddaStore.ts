import type {
  AppNotification,
  CommunitySubmission,
  DiscussionPost,
  EventMode,
  HackathonEvent,
  HostOrganization,
  JoinRequest,
  MemberProfile,
  NativeRegistration,
  ReportCase,
  Team,
  TeamOpening,
  UserRole,
} from "../types/hackadda";

const wait = (min = 320, max = 560) =>
  new Promise<void>((resolve) => {
    const ms = min + Math.floor(Math.random() * (max - min));
    setTimeout(resolve, ms);
  });

export function isValidHttpsUrl(raw: string): boolean {
  if (!raw.trim()) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function normalizeSourceUrl(raw: string): string {
  try {
    const parsed = new URL(raw.trim().toLowerCase());
    return `${parsed.hostname.replace(/^www\./, "")}${parsed.pathname.replace(/\/+$/, "")}`;
  } catch {
    return raw.trim().toLowerCase();
  }
}

export function getTeamRemainingSeats(team: Team): number {
  return Math.max(0, team.targetSize - team.members.length);
}

export function isCutoffPassed(cutoffIso: string): boolean {
  return Date.now() >= new Date(cutoffIso).getTime();
}

export function isClosingWithin72h(regCloseIso: string): boolean {
  const now = Date.now();
  const close = new Date(regCloseIso).getTime();
  const diff = close - now;
  return diff > 0 && diff <= 72 * 60 * 60 * 1000;
}

interface VerificationTokenRecord {
  token: string;
  memberId: string;
  used: boolean;
  expired: boolean;
}

interface ResetTokenRecord {
  token: string;
  memberId: string;
  used: boolean;
}

export interface StoreState {
  currentUserId: string | null;
  activeRole: UserRole;
  members: MemberProfile[];
  events: HackathonEvent[];
  teams: Team[];
  requests: JoinRequest[];
  savedEventIdsByMember: Record<string, string[]>;
  reports: ReportCase[];
  hostOrgs: HostOrganization[];
  nativeRegistrations: NativeRegistration[];
  communitySubmissions: CommunitySubmission[];
  discussions: DiscussionPost[];
  notifications: AppNotification[];
  verificationTokens: VerificationTokenRecord[];
  resetTokens: ResetTokenRecord[];
  concurrentSeatSimulationPendingTeamIds: string[];
}

function createInitialState(): StoreState {
  return {
    currentUserId: null,
    activeRole: "visitor",
    members: [],
    events: [],
    teams: [],
    requests: [],
    savedEventIdsByMember: {},
    reports: [],
    hostOrgs: [],
    nativeRegistrations: [],
    communitySubmissions: [],
    discussions: [],
    notifications: [],
    verificationTokens: [],
    resetTokens: [],
    concurrentSeatSimulationPendingTeamIds: [],
  };
}

let state: StoreState = createInitialState();

const listeners = new Set<() => void>();
function notifyListeners() {
  listeners.forEach((cb) => cb());
}

export function subscribeStore(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function getStoreSnapshot(): StoreState {
  return state;
}

export function getCurrentMember(): MemberProfile | null {
  if (!state.currentUserId) return null;
  return state.members.find((m) => m.id === state.currentUserId) ?? null;
}

export function resetAllDemoData() {
  state = createInitialState();
  notifyListeners();
}

// Role switcher for testing permission boundaries
export async function switchDevRole(role: UserRole): Promise<void> {
  throw new Error("Demo role and roster simulation controls are disabled for the connected backend.");
}

// Toggle host approval state for demoing unapproved vs approved host views
export async function setDevHostApprovalStatus(
  status: "approved" | "pending" | "revoked",
): Promise<void> {
  throw new Error("Demo role and roster simulation controls are disabled for the connected backend.");
}

// 1. AUTHENTICATION
export async function signInMember(
  email: string,
  password: string,
): Promise<{
  ok: boolean;
  error?: string;
  needsVerification?: boolean;
  member?: MemberProfile;
}> {
  try {
    await api("/auth/login", "POST", { email, password });
    pendingSignup = null;
    await refreshBackendState();
    return { ok: true, member: getCurrentMember() ?? undefined };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function signOutMember(): Promise<void> {
  try {
    await api("/auth/logout", "POST");
    await refreshBackendState();
  } catch (error) {
    throw error;
  }
}

export async function createAccount(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ ok: boolean; error?: string; token?: string; email?: string }> {
  try {
    pendingSignup = { email: input.email, password: input.password };
    const data = await api<{ token?: string }>("/auth/register", "POST", input);
    return { ok: true, email: input.email, token: data?.token };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function completePendingVerification() {
  if (!pendingSignup) return { ok: false, needsSignIn: true };
  return signInMember(pendingSignup.email, pendingSignup.password);
}

export async function openVerificationLink(
  token: string,
): Promise<{ ok: boolean; error?: string; member?: MemberProfile }> {
  try {
    await api("/auth/verify", "POST", { token });
    if (pendingSignup) {
      await api("/auth/login", "POST", pendingSignup);
      pendingSignup = null;
    }
    await refreshBackendState();
    return { ok: true, member: getCurrentMember() ?? undefined };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function resendVerificationLink(
  email: string,
): Promise<{ ok: boolean; token?: string; error?: string }> {
  try {
    const data = await api<{ token?: string }>(
      "/auth/resend-verification",
      "POST",
      { email },
    );
    return { ok: true, token: data?.token };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function requestPasswordReset(
  email: string,
): Promise<{ ok: boolean; message: string; simulatedToken?: string }> {
  try {
    await api("/auth/password-reset", "POST", { email });
    return {
      ok: true,
      message: "If eligible, a recovery email was requested.",
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function confirmPasswordReset(
  token: string,
  newPassword: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    await api("/auth/password-reset/confirm", "POST", {
      token,
      password: newPassword,
    });
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

// 2. PROFILE & ACCOUNT DELETION
export async function updateMemberProfile(patch: {
  name: string;
  college: string;
  introduction: string;
  skills: string[];
  availability: string;
  portfolioUrl: string;
  experience: MemberProfile["experience"];
  interests: string[];
}): Promise<{
  ok: boolean;
  fieldErrors?: Record<string, string>;
  error?: string;
}> {
  try {
    await api("/auth/profile", "PATCH", patch);
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function requestAccountDeletion(
  password: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    await api("/me/account", "DELETE", { confirm: true });
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

// 3. EXPLORE & EVENT DETAIL
export interface ExploreFilters {
  query: string;
  mode: "All" | EventMode;
  city: string;
  eligibility: string;
  timeline: "upcoming" | "ongoing" | "completed";
  closingWithin72h: boolean;
  hasOpenTeamSeats: boolean;
  dateFilter: string;
}

export async function queryEvents(
  filters: ExploreFilters,
): Promise<HackathonEvent[]> {
  await wait();
  const q = filters.query.trim().toLowerCase();
  return state.events.filter((ev) => {
    if (ev.status === "draft" || ev.status === "hidden") return false;
    if (ev.timelineBucket !== filters.timeline) return false;

    if (q) {
      const hay = [
        ev.title,
        ev.organizer,
        ev.city,
        ...ev.themes,
        ...ev.techTags,
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    if (filters.mode !== "All" && ev.mode !== filters.mode) return false;
    if (filters.city !== "All cities" && ev.city !== filters.city) return false;
    if (
      filters.eligibility !== "Any student" &&
      !ev.eligibility.toLowerCase().includes(filters.eligibility.toLowerCase())
    ) {
      return false;
    }
    if (
      filters.dateFilter &&
      !ev.eventStartIso.startsWith(filters.dateFilter)
    ) {
      return false;
    }
    if (filters.closingWithin72h) {
      if (ev.status !== "published" || !isClosingWithin72h(ev.regCloseIso))
        return false;
    }
    if (filters.hasOpenTeamSeats) {
      const openCount = state.teams.filter(
        (t) =>
          t.eventId === ev.id &&
          t.status === "recruiting" &&
          getTeamRemainingSeats(t) > 0 &&
          t.openings.some(
            (o) => o.status === "open" && !isCutoffPassed(o.cutoffIso),
          ),
      ).length;
      if (openCount === 0) return false;
    }
    return true;
  });
}

export async function toggleSaveEvent(
  eventId: string,
): Promise<{ ok: boolean; saved: boolean; error?: string }> {
  try {
    const saved =
      state.savedEventIdsByMember[state.currentUserId ?? ""]?.includes(eventId);
    await api("/me/saved-events/" + eventId, saved ? "DELETE" : "PUT");
    await refreshBackendState();
    return { ok: true, saved: !saved };
  } catch (error) {
    return {
      ok: false,
      saved: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

// 4. TEAM BUILDER & APPLY
export interface TeamFilters {
  eventId: string;
  skill: string;
  mode: "All" | EventMode;
  experience: string;
  exactlyOneSeatLeft: boolean;
}

export async function queryTeams(filters: TeamFilters): Promise<Team[]> {
  await wait();
  return state.teams.filter((team) => {
    const ev = state.events.find((e) => e.id === team.eventId);
    if (!ev || ev.status !== "published") return false;
    if (team.status !== "recruiting") return false;
    const remaining = getTeamRemainingSeats(team);
    if (remaining <= 0) return false;

    const liveOpenings = team.openings.filter(
      (o) => o.status === "open" && !isCutoffPassed(o.cutoffIso),
    );
    if (liveOpenings.length === 0) return false;

    if (filters.eventId !== "ALL" && team.eventId !== filters.eventId)
      return false;

    if (filters.exactlyOneSeatLeft && remaining !== 1) {
      return false;
    }

    if (filters.skill !== "Any skill") {
      const matchesSkill = liveOpenings.some(
        (o) =>
          o.neededSkill.toLowerCase().includes(filters.skill.toLowerCase()) ||
          team.missingSkills.some((s) =>
            s.toLowerCase().includes(filters.skill.toLowerCase()),
          ),
      );
      if (!matchesSkill) return false;
    }

    if (filters.mode !== "All") {
      const matchesMode = liveOpenings.some((o) => o.mode === filters.mode);
      if (!matchesMode) return false;
    }

    if (filters.experience !== "Any level") {
      const matchesExp = liveOpenings.some(
        (o) => o.experience === filters.experience,
      );
      if (!matchesExp) return false;
    }

    return true;
  });
}

export async function applyToOpening(input: {
  teamId: string;
  openingId: string;
  introduction: string;
}): Promise<{
  ok: boolean;
  existing?: boolean;
  request?: JoinRequest;
  error?: string;
}> {
  try {
    const result = await api<{ id: string }>(
      "/teams/" + input.teamId + "/openings/" + input.openingId + "/requests",
      "POST",
      { introduction: input.introduction },
    );
    await refreshBackendState();
    return {
      ok: true,
      request: state.requests.find((r) => r.id === result.id),
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function withdrawJoinRequest(
  requestId: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    await api("/join-requests/" + requestId + "/withdraw", "POST");
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

// 5. LEADER WORKSPACE
export async function createNewTeam(input: {
  eventId: string;
  name: string;
  description: string;
  targetSize: number;
  coordinationLink: string;
  missingSkills: string[];
}): Promise<{ ok: boolean; team?: Team; error?: string }> {
  try {
    const result = await api<{ id: string }>("/teams", "POST", {
      eventId: input.eventId,
      name: input.name,
      description: input.description,
      capacity: input.targetSize,
    });
    if (input.coordinationLink)
      await api("/teams/" + result.id + "/coordination", "PATCH", {
        url: input.coordinationLink,
      });
    await refreshBackendState();
    return { ok: true, team: state.teams.find((t) => t.id === result.id) };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function publishTeamOpening(
  teamId: string,
  input: {
    roleTitle: string;
    neededSkill: string;
    seatsAllocated: number;
    experience: TeamOpening["experience"];
    mode: EventMode;
    availability: string;
  },
): Promise<{ ok: boolean; error?: string }> {
  try {
    const event = state.events.find(
      (e) => e.id === state.teams.find((t) => t.id === teamId)?.eventId,
    );
    await api("/teams/" + teamId + "/openings", "POST", {
      title: input.roleTitle,
      skill: input.neededSkill,
      seats: input.seatsAllocated,
      closesAt: event?.regCloseIso,
    });
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function toggleOpeningPause(
  teamId: string,
  openingId: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const opening = state.teams
      .find((t) => t.id === teamId)
      ?.openings.find((o) => o.id === openingId);
    await api("/teams/" + teamId + "/openings/" + openingId, "PATCH", {
      paused: opening?.status === "open",
    });
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

// Dev button: simulates another leader session consuming the last seat concurrently
export async function simulateConcurrentSeatFill(
  teamId: string,
): Promise<{ ok: boolean; error?: string }> {
  throw new Error("Demo role and roster simulation controls are disabled for the connected backend.");
}

export async function decideJoinRequest(
  teamId: string,
  requestId: string,
  decision: "accept" | "decline",
): Promise<{ ok: boolean; conflict?: boolean; error?: string }> {
  try {
    await api(
      "/teams/" + teamId + "/join-requests/" + requestId + "/decision",
      "POST",
      { decision: decision === "accept" ? "accepted" : "declined" },
    );
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function updateCoordinationLink(
  teamId: string,
  link: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    await api("/teams/" + teamId + "/coordination", "PATCH", { url: link });
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function removeTeamMember(
  teamId: string,
  targetMemberId: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    await api("/teams/" + teamId + "/members/" + targetMemberId, "DELETE", {
      reason: "Leader removed member",
    });
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function reopenTeamRecruitment(
  teamId: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    await api('/teams/'+teamId+'/recruitment/reopen','POST');
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function transferTeamLeadership(
  teamId: string,
  newLeaderId: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    await api("/teams/" + teamId + "/transfer", "POST", {
      accountId: newLeaderId,
    });
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function archiveTeam(
  teamId: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    await api("/teams/" + teamId + "/archive", "POST");
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

// 6. REPORTS & OPS QUEUE
export async function submitReport(input: {
  targetType: ReportCase["targetType"];
  targetId: string;
  targetTitle: string;
  reason: string;
  evidenceUrl: string;
}): Promise<{
  ok: boolean;
  caseRef?: string;
  duplicate?: boolean;
  error?: string;
}> {
  try {
    const data = await api<{ id: string }>(
      "/reports",
      "POST",
      { reason: input.reason, targetType: input.targetType, targetId: input.targetId },
    );
    await refreshBackendState();
    return { ok: true, caseRef: data.id };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function resolveReportCase(input: {
  caseId: string;
  action: "correct" | "hide" | "dismiss";
  reason: string;
  correctedCutoffDisplay?: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    if (input.action === "correct")
      throw Error("Correct the event before resolving the report.");
    await api("/ops/reports/" + input.caseId + "/resolve", "POST", {
      action: input.action,
      reason: input.reason,
    });
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function toggleEventVisibilityByOps(
  eventId: string,
  hide: boolean,
  reason: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    await api("/ops/events/" + eventId, "PATCH", {
      status: hide ? "hidden" : "published",
      reason,
    });
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function decideHostOrgGrant(
  orgId: string,
  decision: "approved" | "rejected" | "revoked",
  reason: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    await api("/ops/organizers/" + orgId + "/decision", "POST", {
      decision,
      reason,
    });
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

// 7. COMMUNITY (P1)
export async function submitCommunityOpportunity(input: {
  title: string;
  organizer: string;
  sourceUrl: string;
  registrationUrl: string;
  mode: EventMode;
  city: string;
  regCloseDisplay: string;
  eventDatesDisplay: string;
}): Promise<{
  ok: boolean;
  outcome?: "linked_existing" | "pending_review" | "approved";
  matchedEventId?: string;
  message?: string;
  error?: string;
}> {
  try {
    await api("/community/opportunities", "POST", {
      title: input.title,
      description: input.organizer + " — " + input.eventDatesDisplay,
      sourceUrl: input.sourceUrl,
    });
    await refreshBackendState();
    return { ok: true, outcome: "approved", message: "Opportunity published." };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function createDiscussionPost(
  eventId: string,
  title: string,
  body: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    await api("/community/opportunities", "POST", {
      title,
      description: body,
      sourceUrl: state.events.find((e) => e.id === eventId)?.sourceUrl,
      eventId,
    });
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function addDiscussionComment(
  postId: string,
  body: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    await api("/community/opportunities/" + postId + "/comments", "POST", {
      text: body,
    });
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function toggleDiscussionReaction(postId: string): Promise<void> {
  try {
    const liked = state.discussions
      .find((p) => p.id === postId)
      ?.likedByIds.includes(state.currentUserId ?? "");
    await api(
      "/community/opportunities/" + postId + "/reaction",
      liked ? "DELETE" : "PUT",
    );
    await refreshBackendState();
  } catch (error) {
    throw error;
  }
}

// 8. HOSTING & NATIVE REGISTRATION (P1)
export async function submitHostApprovalRequest(
  orgName: string,
  evidenceUrl: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    await api("/organizers/applications", "POST", {
      organization: orgName,
      evidenceUrl,
    });
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function saveOrPublishHostEvent(input: {
  id?: string;
  title: string;
  mode: EventMode;
  city: string;
  registrationMode: "external" | "native";
  registrationUrl: string;
  sourceUrl: string;
  regCloseDisplay: string;
  eventDatesDisplay: string;
  minTeamSize: number;
  maxTeamSize: number;
  description: string;
  publishNow: boolean;
  regCloseIso: string;
  eventStartIso: string;
  eventEndIso: string;
}): Promise<{ ok: boolean; event?: HackathonEvent; error?: string }> {
  try {
    const result = await api<{ id: string }>("/host/events/ui", "POST", input);
    await refreshBackendState();
    return { ok: true, event: state.events.find((e) => e.id === result.id) };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function hostUpdateEventLifecycle(input: {
  eventId: string;
  action: "announce" | "postpone" | "cancel";
  title: string;
  body: string;
  revisedDates?: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    await api("/host/events/" + input.eventId, "PATCH", {
      title: input.title,
      body: input.body,
      kind:
        input.action === "announce"
          ? "update"
          : input.action === "postpone"
            ? "postponed"
            : "cancelled",
    });
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function submitNativeEntry(input: {
  eventId: string;
  entrantType: "individual" | "team";
  teamId?: string;
  consentConfirmed: boolean;
}): Promise<{ ok: boolean; confirmationRef?: string; error?: string }> {
  try {
    if (!input.consentConfirmed) throw Error("Confirm consent first.");
    const result =
      input.entrantType === "team"
        ? await api<{ id: string }>(
            "/teams/" + input.teamId + "/registration",
            "POST",
          )
        : await api<{ id: string }>(
            "/events/" + input.eventId + "/registrations",
            "POST",
            { confirm: true },
          );
    await refreshBackendState();
    return { ok: true, confirmationRef: result.id };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function decideNativeEntry(
  regId: string,
  decision: "confirmed" | "declined",
  reason: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const entry = state.nativeRegistrations.find((r) => r.id === regId);
    await api(
      "/host/events/" + entry?.eventId + "/registrations/" + regId,
      "PATCH",
      { status: decision, reason },
    );
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

export async function withdrawNativeEntry(
  regId: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const entry = state.nativeRegistrations.find((r) => r.id === regId);
    await api("/events/" + entry?.eventId + "/registrations/me", "DELETE");
    await refreshBackendState();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}

let pendingSignup: { email: string; password: string } | null = null;
async function api<T = unknown>(
  path: string,
  method = "GET",
  body?: object,
): Promise<T> {
  const response = await fetch("/api/v1" + path, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 204) return undefined as T;
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success)
    throw Error(result?.message ?? "Request failed. Please try again.");
  return result.data as T;
}
export async function refreshBackendState() {
  state = await api<StoreState>("/ui/state");
  notifyListeners();
}
export async function consentToTeamEntry(
  teamId: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    await api("/teams/" + teamId + "/registration-consent", "PUT", {
      confirm: true,
    });
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not record consent.",
    };
  }
}
export async function markNotificationsRead(): Promise<void> {
  await api('/me/notifications/read', 'POST');
  await refreshBackendState();
}
