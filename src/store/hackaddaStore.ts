import {
  SEED_COMMUNITY_SUBMISSIONS,
  SEED_DISCUSSIONS,
  SEED_EVENTS,
  SEED_HOST_ORGS,
  SEED_MEMBERS,
  SEED_NATIVE_REGISTRATIONS,
  SEED_NOTIFICATIONS,
  SEED_REPORTS,
  SEED_REQUESTS,
  SEED_TEAMS,
  SIMULATED_NOW_DISPLAY,
  SIMULATED_NOW_ISO,
} from '../data/seedData';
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
} from '../types/hackadda';

const wait = (min = 320, max = 560) =>
  new Promise<void>((resolve) => {
    const ms = min + Math.floor(Math.random() * (max - min));
    setTimeout(resolve, ms);
  });

export function isValidHttpsUrl(raw: string): boolean {
  if (!raw.trim()) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeSourceUrl(raw: string): string {
  try {
    const parsed = new URL(raw.trim().toLowerCase());
    return `${parsed.hostname.replace(/^www\./, '')}${parsed.pathname.replace(/\/+$/, '')}`;
  } catch {
    return raw.trim().toLowerCase();
  }
}

export function getTeamRemainingSeats(team: Team): number {
  return Math.max(0, team.targetSize - team.members.length);
}

export function isCutoffPassed(cutoffIso: string): boolean {
  return new Date(SIMULATED_NOW_ISO).getTime() >= new Date(cutoffIso).getTime();
}

export function isClosingWithin72h(regCloseIso: string): boolean {
  const now = new Date(SIMULATED_NOW_ISO).getTime();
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
    currentUserId: 'mem-asha',
    activeRole: 'member',
    members: structuredClone(SEED_MEMBERS),
    events: structuredClone(SEED_EVENTS),
    teams: structuredClone(SEED_TEAMS),
    requests: structuredClone(SEED_REQUESTS),
    savedEventIdsByMember: {
      'mem-asha': ['ev-deccan-civic', 'ev-cauvery-ai'],
      'mem-kabir': ['ev-deccan-civic'],
      'mem-farah': ['ev-deccan-civic', 'ev-sahyadri-open'],
    },
    reports: structuredClone(SEED_REPORTS),
    hostOrgs: structuredClone(SEED_HOST_ORGS),
    nativeRegistrations: structuredClone(SEED_NATIVE_REGISTRATIONS),
    communitySubmissions: structuredClone(SEED_COMMUNITY_SUBMISSIONS),
    discussions: structuredClone(SEED_DISCUSSIONS),
    notifications: structuredClone(SEED_NOTIFICATIONS),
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
  await wait(120, 200);
  const roleMap: Record<UserRole, string | null> = {
    visitor: null,
    member: 'mem-asha',
    leader: 'mem-kabir',
    host: 'mem-farah',
    operator: 'mem-dev',
  };
  state.activeRole = role;
  state.currentUserId = roleMap[role];
  notifyListeners();
}

// Toggle host approval state for demoing unapproved vs approved host views
export async function setDevHostApprovalStatus(
  status: 'approved' | 'pending' | 'revoked'
): Promise<void> {
  await wait(150, 250);
  const org = state.hostOrgs.find((o) => o.repMemberId === 'mem-farah');
  if (org) {
    org.status = status;
    org.statusReason =
      status === 'approved'
        ? 'Verified faculty appointment letter and official .edu.in domain.'
        : status === 'pending'
          ? 'Pending verification of college letter by Operations.'
          : 'Organization grant temporarily revoked pending ownership review.';
    org.updatedAtDisplay = SIMULATED_NOW_DISPLAY;
  }
  notifyListeners();
}

// 1. AUTHENTICATION
export async function signInMember(
  email: string,
  password: string
): Promise<{ ok: boolean; error?: string; needsVerification?: boolean; member?: MemberProfile }> {
  await wait();
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    return { ok: false, error: 'Please enter both your email address and password.' };
  }
  const member = state.members.find(
    (m) => m.email.toLowerCase() === cleanEmail && !m.hiddenByDeletion
  );
  if (!member || member.password !== password) {
    return { ok: false, error: 'Invalid email or password.' };
  }
  if (!member.emailVerified) {
    return {
      ok: false,
      needsVerification: true,
      error: 'Please verify your email address before signing in.',
    };
  }
  if (member.isSuspended) {
    return { ok: false, error: 'This account is suspended. Contact operations for review.' };
  }
  state.currentUserId = member.id;
  state.activeRole = member.role;
  notifyListeners();
  return { ok: true, member };
}

export async function signOutMember(): Promise<void> {
  await wait(250, 350);
  state.currentUserId = null;
  state.activeRole = 'visitor';
  notifyListeners();
}

export async function createAccount(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ ok: boolean; error?: string; token?: string; email?: string }> {
  await wait();
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!name) return { ok: false, error: 'Full name is required.' };
  if (!email || !email.includes('@')) return { ok: false, error: 'Enter a valid email address.' };
  if (input.password.length < 12) {
    return { ok: false, error: 'Password must be at least 12 characters.' };
  }
  const existing = state.members.find((m) => m.email.toLowerCase() === email && !m.hiddenByDeletion);
  if (existing) {
    return { ok: false, error: 'An account with this email already exists.' };
  }
  const id = `mem-${Date.now()}`;
  const newMember: MemberProfile = {
    id,
    name,
    email,
    emailVerified: false,
    password: input.password,
    college: '',
    experience: 'Beginner-friendly',
    introduction: 'New student builder on HackAdda.',
    skills: ['React'],
    interests: [],
    availability: 'Weekends & evenings (IST)',
    portfolioUrl: '',
    role: 'member',
    isSuspended: false,
    hiddenByDeletion: false,
  };
  const token = `verify-${Math.random().toString(36).slice(2, 10)}`;
  state.members.push(newMember);
  state.verificationTokens.push({ token, memberId: id, used: false, expired: false });
  notifyListeners();
  return { ok: true, token, email };
}

export async function openVerificationLink(
  token: string
): Promise<{ ok: boolean; error?: string; member?: MemberProfile }> {
  await wait();
  const record = state.verificationTokens.find((v) => v.token === token);
  if (!record || record.used || record.expired) {
    return {
      ok: false,
      error: 'Verification link is invalid, expired, or has already been used.',
    };
  }
  const member = state.members.find((m) => m.id === record.memberId);
  if (!member) {
    return { ok: false, error: 'Account record not found.' };
  }
  record.used = true;
  member.emailVerified = true;
  state.currentUserId = member.id;
  state.activeRole = member.role;
  notifyListeners();
  return { ok: true, member };
}

export async function resendVerificationLink(
  email: string
): Promise<{ ok: boolean; token?: string; error?: string }> {
  await wait();
  const member = state.members.find((m) => m.email.toLowerCase() === email.trim().toLowerCase());
  if (!member) {
    return { ok: true }; // Do not leak whether email exists
  }
  state.verificationTokens.forEach((t) => {
    if (t.memberId === member.id) t.expired = true;
  });
  const token = `verify-${Math.random().toString(36).slice(2, 10)}`;
  state.verificationTokens.push({ token, memberId: member.id, used: false, expired: false });
  notifyListeners();
  return { ok: true, token };
}

export async function requestPasswordReset(
  email: string
): Promise<{ ok: boolean; message: string; simulatedToken?: string }> {
  await wait();
  const clean = email.trim().toLowerCase();
  const member = state.members.find((m) => m.email.toLowerCase() === clean && !m.hiddenByDeletion);
  let simulatedToken: string | undefined;
  if (member) {
    simulatedToken = `reset-${Math.random().toString(36).slice(2, 10)}`;
    state.resetTokens.push({ token: simulatedToken, memberId: member.id, used: false });
    notifyListeners();
  }
  return {
    ok: true,
    message:
      'If an account matches that email address, a single-use password reset link has been sent.',
    simulatedToken,
  };
}

export async function confirmPasswordReset(
  token: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  await wait();
  if (newPassword.length < 12) {
    return { ok: false, error: 'New password must be at least 12 characters.' };
  }
  const record = state.resetTokens.find((r) => r.token === token);
  if (!record || record.used) {
    return { ok: false, error: 'This password reset link has already been used or expired.' };
  }
  const member = state.members.find((m) => m.id === record.memberId);
  if (!member) return { ok: false, error: 'Account unavailable.' };
  record.used = true;
  member.password = newPassword;
  if (state.currentUserId === member.id) {
    state.currentUserId = null;
    state.activeRole = 'visitor';
  }
  notifyListeners();
  return { ok: true };
}

// 2. PROFILE & ACCOUNT DELETION
export async function updateMemberProfile(patch: {
  name: string;
  college: string;
  introduction: string;
  skills: string[];
  availability: string;
  portfolioUrl: string;
  experience: MemberProfile['experience'];
  interests: string[];
}): Promise<{ ok: boolean; fieldErrors?: Record<string, string>; error?: string }> {
  await wait();
  const member = getCurrentMember();
  if (!member) return { ok: false, error: 'Sign in required.' };

  const fieldErrors: Record<string, string> = {};
  if (!patch.name.trim()) fieldErrors.name = 'Display name is required.';
  if (!patch.introduction.trim()) fieldErrors.introduction = 'Introduction is required.';
  if (patch.skills.length === 0) fieldErrors.skills = 'Add at least one core skill.';
  if (!patch.availability.trim()) fieldErrors.availability = 'Availability is required.';
  if (patch.portfolioUrl.trim() && !isValidHttpsUrl(patch.portfolioUrl)) {
    fieldErrors.portfolioUrl = 'Links must start with https:// (unsafe schemes rejected).';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }

  member.name = patch.name.trim();
  member.college = patch.college.trim();
  member.introduction = patch.introduction.trim();
  member.skills = patch.skills;
  member.availability = patch.availability;
  member.portfolioUrl = patch.portfolioUrl.trim();
  member.experience = patch.experience;
  member.interests = patch.interests;

  // Keep roster display names in sync
  state.teams.forEach((team) => {
    team.members.forEach((tm) => {
      if (tm.memberId === member.id) tm.name = member.name;
    });
  });

  notifyListeners();
  return { ok: true };
}

export async function requestAccountDeletion(
  password: string
): Promise<{ ok: boolean; error?: string }> {
  await wait();
  const member = getCurrentMember();
  if (!member) return { ok: false, error: 'Sign in required.' };

  if (!password.trim() || password !== member.password) {
    return { ok: false, error: 'Incorrect password. Re-enter your current password to confirm.' };
  }

  // Sole-leader block check
  const ledTeams = state.teams.filter(
    (t) => t.leaderId === member.id && t.status !== 'archived'
  );
  if (ledTeams.length > 0) {
    return {
      ok: false,
      error: `Sole-leader block: you still lead "${ledTeams[0].name}". Transfer leadership to an active teammate or archive the team in Leader Workspace first.`,
    };
  }

  member.hiddenByDeletion = true;
  member.deletionRequestedAt = SIMULATED_NOW_DISPLAY;
  member.retentionDeadline = '09 Jan 2027 (30-day erasure window)';

  // Close pending requests by this user
  state.requests.forEach((req) => {
    if (req.applicantId === member.id && req.status === 'pending') {
      req.status = 'closed';
      req.statusReason = 'Applicant account deletion requested.';
      req.decidedAtDisplay = SIMULATED_NOW_DISPLAY;
    }
  });

  // Remove from non-led teams
  state.teams.forEach((t) => {
    const idx = t.members.findIndex((m) => m.memberId === member.id);
    if (idx !== -1) {
      t.members.splice(idx, 1);
      if (t.status === 'full') t.status = 'paused';
    }
  });

  state.currentUserId = null;
  state.activeRole = 'visitor';
  notifyListeners();
  return { ok: true };
}

// 3. EXPLORE & EVENT DETAIL
export interface ExploreFilters {
  query: string;
  mode: 'All' | EventMode;
  city: string;
  eligibility: string;
  timeline: 'upcoming' | 'ongoing' | 'completed';
  closingWithin72h: boolean;
  hasOpenTeamSeats: boolean;
  dateFilter: string;
}

export async function queryEvents(filters: ExploreFilters): Promise<HackathonEvent[]> {
  await wait();
  const q = filters.query.trim().toLowerCase();
  return state.events.filter((ev) => {
    if (ev.status === 'draft' || ev.status === 'hidden') return false;
    if (ev.timelineBucket !== filters.timeline) return false;

    if (q) {
      const hay = [
        ev.title,
        ev.organizer,
        ev.city,
        ...ev.themes,
        ...ev.techTags,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    if (filters.mode !== 'All' && ev.mode !== filters.mode) return false;
    if (filters.city !== 'All cities' && ev.city !== filters.city) return false;
    if (
      filters.eligibility !== 'Any student' &&
      !ev.eligibility.toLowerCase().includes(filters.eligibility.toLowerCase())
    ) {
      return false;
    }
    if (filters.dateFilter && !ev.eventStartIso.startsWith(filters.dateFilter)) {
      return false;
    }
    if (filters.closingWithin72h) {
      if (ev.status !== 'published' || !isClosingWithin72h(ev.regCloseIso)) return false;
    }
    if (filters.hasOpenTeamSeats) {
      const openCount = state.teams.filter(
        (t) =>
          t.eventId === ev.id &&
          t.status === 'recruiting' &&
          getTeamRemainingSeats(t) > 0 &&
          t.openings.some((o) => o.status === 'open' && !isCutoffPassed(o.cutoffIso))
      ).length;
      if (openCount === 0) return false;
    }
    return true;
  });
}

export async function toggleSaveEvent(
  eventId: string
): Promise<{ ok: boolean; saved: boolean; error?: string }> {
  await wait(240, 380);
  const member = getCurrentMember();
  if (!member) return { ok: false, saved: false, error: 'Sign in to save events.' };
  const list = state.savedEventIdsByMember[member.id] ?? [];
  const exists = list.includes(eventId);
  if (exists) {
    state.savedEventIdsByMember[member.id] = list.filter((id) => id !== eventId);
  } else {
    state.savedEventIdsByMember[member.id] = [...list, eventId];
  }
  notifyListeners();
  return { ok: true, saved: !exists };
}

// 4. TEAM BUILDER & APPLY
export interface TeamFilters {
  eventId: string;
  skill: string;
  mode: 'All' | EventMode;
  experience: string;
  exactlyOneSeatLeft: boolean;
}

export async function queryTeams(filters: TeamFilters): Promise<Team[]> {
  await wait();
  return state.teams.filter((team) => {
    const ev = state.events.find((e) => e.id === team.eventId);
    if (!ev || ev.status !== 'published') return false;
    if (team.status !== 'recruiting') return false;
    const remaining = getTeamRemainingSeats(team);
    if (remaining <= 0) return false;

    const liveOpenings = team.openings.filter(
      (o) => o.status === 'open' && !isCutoffPassed(o.cutoffIso)
    );
    if (liveOpenings.length === 0) return false;

    if (filters.eventId !== 'ALL' && team.eventId !== filters.eventId) return false;

    if (filters.exactlyOneSeatLeft && remaining !== 1) {
      return false;
    }

    if (filters.skill !== 'Any skill') {
      const matchesSkill = liveOpenings.some(
        (o) =>
          o.neededSkill.toLowerCase().includes(filters.skill.toLowerCase()) ||
          team.missingSkills.some((s) => s.toLowerCase().includes(filters.skill.toLowerCase()))
      );
      if (!matchesSkill) return false;
    }

    if (filters.mode !== 'All') {
      const matchesMode = liveOpenings.some((o) => o.mode === filters.mode);
      if (!matchesMode) return false;
    }

    if (filters.experience !== 'Any level') {
      const matchesExp = liveOpenings.some((o) => o.experience === filters.experience);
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
  await wait();
  const member = getCurrentMember();
  if (!member) {
    return { ok: false, error: 'Please sign in before submitting a join request.' };
  }
  if (!member.emailVerified || member.isSuspended) {
    return { ok: false, error: 'Only verified active members can apply.' };
  }
  const intro = input.introduction.trim();
  if (!intro) {
    return { ok: false, error: 'Introduction cannot be empty. Tell the leader what you can contribute.' };
  }

  const team = state.teams.find((t) => t.id === input.teamId);
  if (!team) return { ok: false, error: 'Team not found.' };
  const ev = state.events.find((e) => e.id === team.eventId);
  if (!ev || ev.status !== 'published') {
    return { ok: false, error: `Applications are locked because this event is ${ev?.status ?? 'unavailable'}.` };
  }
  if (team.status !== 'recruiting' || getTeamRemainingSeats(team) <= 0) {
    return { ok: false, error: 'This team is no longer accepting new requests.' };
  }
  const opening = team.openings.find((o) => o.id === input.openingId);
  if (!opening || opening.status !== 'open') {
    return { ok: false, error: 'This opening is paused or already filled.' };
  }

  // Exclusive cutoff check
  if (isCutoffPassed(opening.cutoffIso)) {
    return {
      ok: false,
      error: `Cutoff passed: this opening closed at ${opening.cutoffDisplay}.`,
    };
  }
  if (isCutoffPassed(ev.regCloseIso)) {
    return {
      ok: false,
      error: `Cutoff passed: registration closed at ${ev.regCloseDisplay}.`,
    };
  }

  // Already active member of this team or another team at same event
  const activeSameEvent = state.teams.find(
    (t) =>
      t.eventId === team.eventId &&
      t.status !== 'archived' &&
      t.members.some((m) => m.memberId === member.id)
  );
  if (activeSameEvent) {
    return {
      ok: false,
      error: `One team per event rule: you are already an active member of "${activeSameEvent.name}" for this event.`,
    };
  }

  // Duplicate pending request check (1 pending per applicant per opening)
  const existingPending = state.requests.find(
    (r) =>
      r.applicantId === member.id &&
      r.openingId === opening.id &&
      r.status === 'pending'
  );
  if (existingPending) {
    return { ok: true, existing: true, request: existingPending };
  }

  const req: JoinRequest = {
    id: `req-${Date.now()}`,
    teamId: team.id,
    openingId: opening.id,
    eventId: team.eventId,
    applicantId: member.id,
    introduction: intro,
    status: 'pending',
    createdAtDisplay: SIMULATED_NOW_DISPLAY,
  };
  state.requests.unshift(req);

  state.notifications.unshift({
    id: `notif-${Date.now()}`,
    recipientId: team.leaderId,
    title: `New request for ${team.name}`,
    detail: `${member.name} applied to ${opening.roleTitle}.`,
    linkTo: '/workspace',
    createdAtDisplay: SIMULATED_NOW_DISPLAY,
    read: false,
  });

  notifyListeners();
  return { ok: true, request: req };
}

export async function withdrawJoinRequest(
  requestId: string
): Promise<{ ok: boolean; error?: string }> {
  await wait();
  const member = getCurrentMember();
  if (!member) return { ok: false, error: 'Sign in required.' };
  const req = state.requests.find((r) => r.id === requestId);
  if (!req || req.applicantId !== member.id) {
    return { ok: false, error: 'Request not found.' };
  }
  if (req.status !== 'pending') {
    return { ok: false, error: `Cannot withdraw — request is already ${req.status}.` };
  }
  req.status = 'withdrawn';
  req.statusReason = 'Withdrawn by applicant before leader decision.';
  req.decidedAtDisplay = SIMULATED_NOW_DISPLAY;
  notifyListeners();
  return { ok: true };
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
  await wait();
  const member = getCurrentMember();
  if (!member || !member.emailVerified || member.isSuspended) {
    return { ok: false, error: 'Verified account required to create a team.' };
  }
  const ev = state.events.find((e) => e.id === input.eventId);
  if (!ev || ev.status !== 'published') {
    return { ok: false, error: 'Select an open published event.' };
  }
  if (!input.name.trim() || !input.description.trim()) {
    return { ok: false, error: 'Team name and project description are required.' };
  }
  if (input.targetSize < ev.minTeamSize || input.targetSize > ev.maxTeamSize) {
    return {
      ok: false,
      error: `Target size must be between ${ev.minTeamSize} and ${ev.maxTeamSize} members for this event.`,
    };
  }
  if (input.coordinationLink.trim() && !isValidHttpsUrl(input.coordinationLink)) {
    return { ok: false, error: 'Coordination link must use https://.' };
  }

  // Enforce 1 active team per member per event
  const existingTeam = state.teams.find(
    (t) =>
      t.eventId === ev.id &&
      t.status !== 'archived' &&
      t.members.some((m) => m.memberId === member.id)
  );
  if (existingTeam) {
    return {
      ok: false,
      error: `You already belong to "${existingTeam.name}" for this event.`,
    };
  }

  const newTeam: Team = {
    id: `team-${Date.now()}`,
    code: `TEAM-${input.name.trim().slice(0, 6).toUpperCase().replace(/\s+/g, '')}-${Math.floor(10 + Math.random() * 89)}`,
    eventId: ev.id,
    name: input.name.trim(),
    description: input.description.trim(),
    targetSize: input.targetSize,
    status: input.targetSize > 1 ? 'recruiting' : 'full',
    coordinationLink: input.coordinationLink.trim() || 'https://discord.gg/hackadda-team',
    leaderId: member.id,
    members: [
      {
        memberId: member.id,
        name: member.name,
        college: member.college || 'Student Builder',
        roleLabel: 'Team Founder',
        skills: member.skills.slice(0, 2),
        isLeader: true,
        joinedAtDisplay: SIMULATED_NOW_DISPLAY,
      },
    ],
    openings: [],
    representedSkills: [...member.skills],
    missingSkills: input.missingSkills,
    removedMemberIds: [],
    projectLinks: [],
  };
  state.teams.unshift(newTeam);
  state.activeRole = 'leader';
  notifyListeners();
  return { ok: true, team: newTeam };
}

export async function publishTeamOpening(
  teamId: string,
  input: {
    roleTitle: string;
    neededSkill: string;
    seatsAllocated: number;
    experience: TeamOpening['experience'];
    mode: EventMode;
    availability: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  await wait();
  const member = getCurrentMember();
  const team = state.teams.find((t) => t.id === teamId);
  if (!member || !team || team.leaderId !== member.id) {
    return { ok: false, error: 'Only the team leader can publish openings.' };
  }
  const ev = state.events.find((e) => e.id === team.eventId);
  if (!ev || ev.status !== 'published') {
    return { ok: false, error: 'Cannot publish openings for a closed or cancelled event.' };
  }
  const remaining = getTeamRemainingSeats(team);
  const currentlyAdvertised = team.openings
    .filter((o) => o.status === 'open' || o.status === 'paused')
    .reduce((acc, o) => acc + o.seatsAllocated, 0);
  if (input.seatsAllocated < 1 || currentlyAdvertised + input.seatsAllocated > remaining) {
    return {
      ok: false,
      error: `Seat limit exceeded: ${remaining} remaining seat(s) total, and ${currentlyAdvertised} already advertised.`,
    };
  }
  const opening: TeamOpening = {
    id: `op-${Date.now()}`,
    teamId: team.id,
    roleTitle: input.roleTitle.trim() || input.neededSkill,
    neededSkill: input.neededSkill,
    seatsAllocated: input.seatsAllocated,
    experience: input.experience,
    mode: input.mode,
    availability: input.availability.trim() || 'Hackathon weekend (IST)',
    cutoffIso: ev.regCloseIso,
    cutoffDisplay: ev.regCloseDisplay,
    status: 'open',
  };
  team.openings.push(opening);
  if (!team.missingSkills.includes(input.neededSkill)) {
    team.missingSkills.push(input.neededSkill);
  }
  team.status = 'recruiting';
  notifyListeners();
  return { ok: true };
}

export async function toggleOpeningPause(
  teamId: string,
  openingId: string
): Promise<{ ok: boolean; error?: string }> {
  await wait(240, 380);
  const member = getCurrentMember();
  const team = state.teams.find((t) => t.id === teamId);
  if (!member || !team || team.leaderId !== member.id) {
    return { ok: false, error: 'Leader permission required.' };
  }
  const opening = team.openings.find((o) => o.id === openingId);
  if (!opening) return { ok: false, error: 'Opening not found.' };
  if (opening.status === 'open') opening.status = 'paused';
  else if (opening.status === 'paused') opening.status = 'open';
  notifyListeners();
  return { ok: true };
}

// Dev button: simulates another leader session consuming the last seat concurrently
export async function simulateConcurrentSeatFill(
  teamId: string
): Promise<{ ok: boolean; error?: string }> {
  await wait(220, 340);
  const team = state.teams.find((t) => t.id === teamId);
  if (!team) return { ok: false, error: 'Team not found.' };
  if (getTeamRemainingSeats(team) <= 0) {
    return { ok: false, error: 'Team is already at full capacity.' };
  }
  if (!state.concurrentSeatSimulationPendingTeamIds.includes(teamId)) {
    state.concurrentSeatSimulationPendingTeamIds.push(teamId);
  }
  // Fill all remaining seats in authoritative roster with simulated concurrent accept
  team.members.push({
    memberId: `mem-concurrent-${Date.now()}`,
    name: 'Ananya S. (Concurrent Accept)',
    college: 'DIT Pune · 3rd yr',
    roleLabel: 'Frontend & UI/UX',
    skills: ['React', 'Figma'],
    isLeader: false,
    joinedAtDisplay: SIMULATED_NOW_DISPLAY,
  });
  if (getTeamRemainingSeats(team) === 0) {
    team.status = 'full';
    team.openings.forEach((o) => {
      if (o.status === 'open' || o.status === 'paused') o.status = 'filled';
    });
  }
  notifyListeners();
  return { ok: true };
}

export async function decideJoinRequest(
  teamId: string,
  requestId: string,
  decision: 'accept' | 'decline'
): Promise<{ ok: boolean; conflict?: boolean; error?: string }> {
  await wait();
  const member = getCurrentMember();
  const team = state.teams.find((t) => t.id === teamId);
  if (!member || !team || team.leaderId !== member.id) {
    return { ok: false, error: 'Only the active team leader can decide requests.' };
  }
  const req = state.requests.find((r) => r.id === requestId && r.teamId === teamId);
  if (!req) return { ok: false, error: 'Request not found.' };
  if (req.status !== 'pending') {
    return {
      ok: false,
      conflict: true,
      error: `Request is already ${req.status}${req.statusReason ? `: ${req.statusReason}` : '.'}`,
    };
  }

  if (decision === 'decline') {
    req.status = 'declined';
    req.statusReason = 'Declined by team leader.';
    req.decidedAtDisplay = SIMULATED_NOW_DISPLAY;
    state.notifications.unshift({
      id: `notif-${Date.now()}`,
      recipientId: req.applicantId,
      title: `Update from ${team.name}`,
      detail: 'Your join request was declined.',
      linkTo: '/dashboard',
      createdAtDisplay: SIMULATED_NOW_DISPLAY,
      read: false,
    });
    notifyListeners();
    return { ok: true };
  }

  // ACCEPT PATH: Recheck cutoff, capacity, same-event membership
  const ev = state.events.find((e) => e.id === team.eventId);
  const opening = team.openings.find((o) => o.id === req.openingId);
  if (!ev || ev.status !== 'published' || isCutoffPassed(ev.regCloseIso)) {
    return { ok: false, error: `Registration closed at ${ev?.regCloseDisplay ?? 'cutoff'}.` };
  }
  if (opening && isCutoffPassed(opening.cutoffIso)) {
    return { ok: false, error: `Opening cutoff passed at ${opening.cutoffDisplay}.` };
  }

  // Check capacity (catches concurrent last-seat fill!)
  if (getTeamRemainingSeats(team) <= 0) {
    state.concurrentSeatSimulationPendingTeamIds =
      state.concurrentSeatSimulationPendingTeamIds.filter((id) => id !== teamId);
    state.requests.forEach((other) => {
      if (other.teamId === teamId && other.status === 'pending') {
        other.status = 'closed';
        other.statusReason = 'Another decision filled this seat.';
        other.decidedAtDisplay = SIMULATED_NOW_DISPLAY;
      }
    });
    notifyListeners();
    return {
      ok: false,
      conflict: true,
      error: 'Another decision filled this seat. Roster reloaded at capacity and remaining pending requests were closed.',
    };
  }

  // Check if applicant already joined another team for this event
  const applicantOtherTeam = state.teams.find(
    (t) =>
      t.eventId === team.eventId &&
      t.status !== 'archived' &&
      t.members.some((m) => m.memberId === req.applicantId)
  );
  if (applicantOtherTeam) {
    req.status = 'closed';
    req.statusReason = `Applicant already joined "${applicantOtherTeam.name}" for this event.`;
    req.decidedAtDisplay = SIMULATED_NOW_DISPLAY;
    notifyListeners();
    return {
      ok: false,
      conflict: true,
      error: `Applicant already joined "${applicantOtherTeam.name}" for this event. Request closed without consuming a seat.`,
    };
  }

  const applicant = state.members.find((m) => m.id === req.applicantId);
  if (!applicant) return { ok: false, error: 'Applicant account unavailable.' };

  // Commit membership + request + close competing requests in one atomic update
  team.members.push({
    memberId: applicant.id,
    name: applicant.name,
    college: applicant.college || 'Student Builder',
    roleLabel: opening?.roleTitle ?? 'Teammate',
    skills: applicant.skills.slice(0, 2),
    isLeader: false,
    joinedAtDisplay: SIMULATED_NOW_DISPLAY,
  });
  // Ensure they are no longer in removed list if re-accepted
  team.removedMemberIds = team.removedMemberIds.filter((id) => id !== applicant.id);
  applicant.skills.forEach((sk) => {
    if (!team.representedSkills.includes(sk)) team.representedSkills.push(sk);
  });

  req.status = 'accepted';
  req.statusReason = 'Accepted into roster.';
  req.decidedAtDisplay = SIMULATED_NOW_DISPLAY;

  if (opening) {
    if (opening.seatsAllocated <= 1) {
      opening.status = 'filled';
    } else {
      opening.seatsAllocated -= 1;
    }
  }

  // Close applicant's OTHER pending requests for the same event
  state.requests.forEach((other) => {
    if (
      other.id !== req.id &&
      other.applicantId === applicant.id &&
      other.eventId === team.eventId &&
      other.status === 'pending'
    ) {
      other.status = 'closed';
      other.statusReason = `Auto-closed upon joining ${team.name} for this event.`;
      other.decidedAtDisplay = SIMULATED_NOW_DISPLAY;
    }
  });

  // If team reached full capacity, close all remaining pending requests on this team
  if (getTeamRemainingSeats(team) === 0) {
    team.status = 'full';
    team.openings.forEach((o) => {
      if (o.status === 'open' || o.status === 'paused') o.status = 'filled';
    });
    state.requests.forEach((other) => {
      if (other.teamId === team.id && other.status === 'pending') {
        other.status = 'closed';
        other.statusReason = 'Team reached capacity.';
        other.decidedAtDisplay = SIMULATED_NOW_DISPLAY;
      }
    });
  }

  state.notifications.unshift({
    id: `notif-${Date.now()}`,
    recipientId: applicant.id,
    title: `Accepted into ${team.name}!`,
    detail: `Team-only coordination link unlocked in My Dashboard.`,
    linkTo: '/dashboard',
    createdAtDisplay: SIMULATED_NOW_DISPLAY,
    read: false,
  });

  notifyListeners();
  return { ok: true };
}

export async function updateCoordinationLink(
  teamId: string,
  link: string
): Promise<{ ok: boolean; error?: string }> {
  await wait(240, 380);
  const member = getCurrentMember();
  const team = state.teams.find((t) => t.id === teamId);
  if (!member || !team || team.leaderId !== member.id) {
    return { ok: false, error: 'Leader permission required.' };
  }
  if (!isValidHttpsUrl(link)) {
    return { ok: false, error: 'Coordination link must start with https://.' };
  }
  team.coordinationLink = link.trim();
  notifyListeners();
  return { ok: true };
}

export async function removeTeamMember(
  teamId: string,
  targetMemberId: string
): Promise<{ ok: boolean; error?: string }> {
  await wait();
  const member = getCurrentMember();
  const team = state.teams.find((t) => t.id === teamId);
  if (!member || !team || team.leaderId !== member.id) {
    return { ok: false, error: 'Leader permission required.' };
  }
  if (targetMemberId === team.leaderId) {
    return { ok: false, error: 'Transfer leadership before leaving or removing yourself.' };
  }
  team.members = team.members.filter((m) => m.memberId !== targetMemberId);
  if (!team.removedMemberIds.includes(targetMemberId)) {
    team.removedMemberIds.push(targetMemberId);
  }
  // Freed seats remain unpublished until leader explicitly reopens recruitment
  if (team.status === 'full') {
    team.status = 'paused';
  }
  state.notifications.unshift({
    id: `notif-${Date.now()}`,
    recipientId: targetMemberId,
    title: `Removed from ${team.name}`,
    detail: 'Access to the team coordination link has ended.',
    linkTo: '/dashboard',
    createdAtDisplay: SIMULATED_NOW_DISPLAY,
    read: false,
  });
  notifyListeners();
  return { ok: true };
}

export async function reopenTeamRecruitment(teamId: string): Promise<{ ok: boolean; error?: string }> {
  await wait(200, 320);
  const member = getCurrentMember();
  const team = state.teams.find((t) => t.id === teamId);
  if (!member || !team || team.leaderId !== member.id) {
    return { ok: false, error: 'Leader permission required.' };
  }
  if (getTeamRemainingSeats(team) <= 0) {
    return { ok: false, error: 'No remaining seats to reopen.' };
  }
  team.status = 'recruiting';
  notifyListeners();
  return { ok: true };
}

export async function transferTeamLeadership(
  teamId: string,
  newLeaderId: string
): Promise<{ ok: boolean; error?: string }> {
  await wait();
  const member = getCurrentMember();
  const team = state.teams.find((t) => t.id === teamId);
  if (!member || !team || team.leaderId !== member.id) {
    return { ok: false, error: 'Only current leader can transfer leadership.' };
  }
  const target = team.members.find((m) => m.memberId === newLeaderId);
  if (!target) return { ok: false, error: 'Target must be an active member of this team.' };

  team.members.forEach((m) => {
    m.isLeader = m.memberId === newLeaderId;
  });
  team.leaderId = newLeaderId;
  notifyListeners();
  return { ok: true };
}

export async function archiveTeam(teamId: string): Promise<{ ok: boolean; error?: string }> {
  await wait();
  const member = getCurrentMember();
  const team = state.teams.find((t) => t.id === teamId);
  if (!member || !team || team.leaderId !== member.id) {
    return { ok: false, error: 'Only the team leader can archive this team.' };
  }
  team.status = 'archived';
  team.openings.forEach((o) => {
    if (o.status === 'open' || o.status === 'paused') o.status = 'expired';
  });
  state.requests.forEach((r) => {
    if (r.teamId === teamId && r.status === 'pending') {
      r.status = 'closed';
      r.statusReason = 'Team was archived by its leader.';
      r.decidedAtDisplay = SIMULATED_NOW_DISPLAY;
    }
  });
  notifyListeners();
  return { ok: true };
}

// 6. REPORTS & OPS QUEUE
export async function submitReport(input: {
  targetType: ReportCase['targetType'];
  targetId: string;
  targetTitle: string;
  reason: string;
  evidenceUrl: string;
}): Promise<{ ok: boolean; caseRef?: string; duplicate?: boolean; error?: string }> {
  await wait();
  const member = getCurrentMember();
  if (!member) return { ok: false, error: 'Please sign in to submit a report.' };
  if (!input.reason.trim()) return { ok: false, error: 'Please select or enter a reason.' };
  if (input.evidenceUrl.trim() && !isValidHttpsUrl(input.evidenceUrl)) {
    return { ok: false, error: 'Evidence URL must use https://.' };
  }

  const existingOpen = state.reports.find(
    (c) => c.status === 'open' && c.targetType === input.targetType && c.targetId === input.targetId
  );
  if (existingOpen) {
    if (existingOpen.reporterIds.includes(member.id)) {
      return { ok: true, duplicate: true, caseRef: existingOpen.caseRef };
    }
    existingOpen.reporterIds.push(member.id);
    notifyListeners();
    return { ok: true, duplicate: true, caseRef: existingOpen.caseRef };
  }

  const caseRef = `CASE-${Math.floor(8850 + Math.random() * 1100)}`;
  const newCase: ReportCase = {
    id: `case-${Date.now()}`,
    caseRef,
    targetType: input.targetType,
    targetId: input.targetId,
    targetTitle: input.targetTitle,
    reason: input.reason.trim(),
    evidenceUrl: input.evidenceUrl.trim(),
    reporterIds: [member.id],
    status: 'open',
    urgency: input.reason.toLowerCase().includes('impersonation') || input.reason.toLowerCase().includes('deadline')
      ? 'URGENT'
      : 'STANDARD',
    assignedTo: 'Dev Verma (RV-02)',
    listedFact: `Reported: ${input.reason.trim()}`,
    sourceEvidence: input.evidenceUrl.trim() || 'Awaiting source check',
    createdAtDisplay: SIMULATED_NOW_DISPLAY,
  };
  state.reports.unshift(newCase);
  notifyListeners();
  return { ok: true, duplicate: false, caseRef };
}

export async function resolveReportCase(input: {
  caseId: string;
  action: 'correct' | 'hide' | 'dismiss';
  reason: string;
  correctedCutoffDisplay?: string;
}): Promise<{ ok: boolean; error?: string }> {
  await wait();
  if (state.activeRole !== 'operator') {
    return { ok: false, error: 'Access denied: Operator role required.' };
  }
  if (!input.reason.trim()) {
    return { ok: false, error: 'A decision note / reason is required for every review.' };
  }
  const c = state.reports.find((r) => r.id === input.caseId);
  if (!c) return { ok: false, error: 'Case not found.' };
  if (c.status === 'resolved') {
    return {
      ok: false,
      error: `Already resolved (${c.dispositionAction}) by ${c.assignedTo}: "${c.dispositionNote}".`,
    };
  }

  if (input.action === 'correct' && c.targetType === 'event') {
    const ev = state.events.find((e) => e.id === c.targetId);
    if (ev) {
      ev.regCloseDisplay = input.correctedCutoffDisplay?.trim() || '15 Dec, 23:59 IST';
      ev.regCloseIso = '2026-12-15T23:59:00+05:30';
      ev.correctionNote = `Corrected by Ops: ${input.reason.trim()}`;
    }
  } else if (input.action === 'hide') {
    if (c.targetType === 'event') {
      const ev = state.events.find((e) => e.id === c.targetId);
      if (ev) ev.status = 'hidden';
    } else if (c.targetType === 'team') {
      const t = state.teams.find((tm) => tm.id === c.targetId);
      if (t) t.status = 'paused';
    } else if (c.targetType === 'discussion') {
      const d = state.discussions.find((dp) => dp.id === c.targetId);
      if (d) d.hidden = true;
    }
  }

  c.status = 'resolved';
  c.dispositionAction = input.action.toUpperCase();
  c.dispositionNote = input.reason.trim();
  c.resolvedAtDisplay = SIMULATED_NOW_DISPLAY;
  notifyListeners();
  return { ok: true };
}

export async function toggleEventVisibilityByOps(
  eventId: string,
  hide: boolean,
  reason: string
): Promise<{ ok: boolean; error?: string }> {
  await wait();
  if (state.activeRole !== 'operator') {
    return { ok: false, error: 'Operator role required.' };
  }
  if (!reason.trim()) return { ok: false, error: 'Reason is required.' };
  const ev = state.events.find((e) => e.id === eventId);
  if (!ev) return { ok: false, error: 'Event not found.' };
  if (hide) {
    ev.status = 'hidden';
  } else {
    // Restoration rechecks deadline
    ev.status = isCutoffPassed(ev.regCloseIso) ? 'closed' : 'published';
    ev.correctionNote = `Restored by Ops: ${reason.trim()}`;
  }
  notifyListeners();
  return { ok: true };
}

export async function decideHostOrgGrant(
  orgId: string,
  decision: 'approved' | 'rejected' | 'revoked',
  reason: string
): Promise<{ ok: boolean; error?: string }> {
  await wait();
  const member = getCurrentMember();
  if (state.activeRole !== 'operator' || !member) {
    return { ok: false, error: 'Operator role required.' };
  }
  if (!reason.trim()) return { ok: false, error: 'Decision reason is required.' };
  const org = state.hostOrgs.find((o) => o.id === orgId);
  if (!org) return { ok: false, error: 'Organization request not found.' };
  if (org.repMemberId === member.id) {
    return { ok: false, error: 'Conflict of interest: reviewers cannot approve their own organization.' };
  }
  org.status = decision;
  org.statusReason = reason.trim();
  org.updatedAtDisplay = SIMULATED_NOW_DISPLAY;
  notifyListeners();
  return { ok: true };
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
  outcome?: 'linked_existing' | 'pending_review' | 'approved';
  matchedEventId?: string;
  message?: string;
  error?: string;
}> {
  await wait();
  const member = getCurrentMember();
  if (!member) return { ok: false, error: 'Sign in required to submit an opportunity.' };
  if (!input.title.trim() || !input.organizer.trim()) {
    return { ok: false, error: 'Title and organizer are required.' };
  }
  if (!isValidHttpsUrl(input.sourceUrl) || !isValidHttpsUrl(input.registrationUrl)) {
    return { ok: false, error: 'Official source and registration URLs must start with https://.' };
  }

  const normSrc = normalizeSourceUrl(input.sourceUrl);
  const exactMatch = state.events.find((e) => normalizeSourceUrl(e.sourceUrl) === normSrc);
  if (exactMatch) {
    state.communitySubmissions.unshift({
      id: `sub-${Date.now()}`,
      ...input,
      submitterId: member.id,
      submitterName: member.name,
      status: 'linked_existing',
      matchedEventId: exactMatch.id,
      reviewNote: `Normalized source URL matched existing event "${exactMatch.title}".`,
      createdAtDisplay: SIMULATED_NOW_DISPLAY,
    });
    notifyListeners();
    return {
      ok: true,
      outcome: 'linked_existing',
      matchedEventId: exactMatch.id,
      message: `Duplicate source detected — routed to existing listing "${exactMatch.title}".`,
    };
  }

  const ambiguous = state.events.find(
    (e) =>
      e.city.toLowerCase() === input.city.trim().toLowerCase() &&
      e.title.toLowerCase().split(' ').some((w) => w.length > 4 && input.title.toLowerCase().includes(w))
  );
  if (ambiguous) {
    state.communitySubmissions.unshift({
      id: `sub-${Date.now()}`,
      ...input,
      submitterId: member.id,
      submitterName: member.name,
      status: 'pending_review',
      matchedEventId: ambiguous.id,
      reviewNote: `Possible overlap with "${ambiguous.title}". Held for reviewer verification.`,
      createdAtDisplay: SIMULATED_NOW_DISPLAY,
    });
    notifyListeners();
    return {
      ok: true,
      outcome: 'pending_review',
      message: `Ambiguous match with "${ambiguous.title}" — submitted to review queue.`,
    };
  }

  const newEventId = `ev-comm-${Date.now()}`;
  const newEv: HackathonEvent = {
    id: newEventId,
    code: `COMM-${Math.floor(100 + Math.random() * 899)}`,
    title: input.title.trim(),
    organizer: input.organizer.trim(),
    sourceLabel: 'Community',
    sourceUrl: input.sourceUrl.trim(),
    registrationUrl: input.registrationUrl.trim(),
    registrationSiteName: 'Official Source',
    registrationMode: 'external',
    nativeIntakeOpen: false,
    mode: input.mode,
    city: input.city.trim() || 'Pan-India',
    eligibility: 'Any student',
    minTeamSize: 2,
    maxTeamSize: 4,
    regCloseIso: '2026-12-23T23:59:00+05:30',
    regCloseDisplay: input.regCloseDisplay.trim() || '23 Dec, 23:59 IST',
    eventStartIso: '2027-01-12T09:00:00+05:30',
    eventEndIso: '2027-01-13T18:00:00+05:30',
    eventDatesDisplay: input.eventDatesDisplay.trim() || '12–13 Jan 2027',
    status: 'published',
    timelineBucket: 'upcoming',
    description: `Community-sourced opportunity shared by ${member.name}. Verified HTTPS source attached.`,
    themes: ['Community Listing'],
    techTags: ['React', 'Python'],
    rules: ['Check official source link for full eligibility details.'],
    prizes: 'Unspecified',
    schedule: [{ timeIst: input.regCloseDisplay || '23 Dec, 23:59 IST', label: 'Registration cutoff' }],
    contributorName: member.name,
    announcements: [],
  };
  state.events.unshift(newEv);
  state.communitySubmissions.unshift({
    id: `sub-${Date.now()}`,
    ...input,
    submitterId: member.id,
    submitterName: member.name,
    status: 'approved',
    matchedEventId: newEventId,
    createdAtDisplay: SIMULATED_NOW_DISPLAY,
  });
  notifyListeners();
  return {
    ok: true,
    outcome: 'approved',
    matchedEventId: newEventId,
    message: 'Accepted with a Community label and linked to Team Builder.',
  };
}

export async function createDiscussionPost(
  eventId: string,
  title: string,
  body: string
): Promise<{ ok: boolean; error?: string }> {
  await wait(240, 380);
  const member = getCurrentMember();
  if (!member) return { ok: false, error: 'Sign in required to post.' };
  if (!title.trim() || !body.trim()) return { ok: false, error: 'Title and message are required.' };
  state.discussions.unshift({
    id: `disc-${Date.now()}`,
    eventId,
    authorId: member.id,
    authorName: member.name,
    title: title.trim(),
    body: body.trim(),
    createdAtDisplay: SIMULATED_NOW_DISPLAY,
    likedByIds: [],
    hidden: false,
    comments: [],
  });
  notifyListeners();
  return { ok: true };
}

export async function addDiscussionComment(
  postId: string,
  body: string
): Promise<{ ok: boolean; error?: string }> {
  await wait(220, 340);
  const member = getCurrentMember();
  if (!member) return { ok: false, error: 'Sign in required to comment.' };
  if (!body.trim()) return { ok: false, error: 'Comment cannot be empty.' };
  const post = state.discussions.find((d) => d.id === postId && !d.hidden);
  if (!post) return { ok: false, error: 'Discussion unavailable.' };
  post.comments.push({
    id: `com-${Date.now()}`,
    authorId: member.id,
    authorName: member.name,
    body: body.trim(),
    createdAtDisplay: SIMULATED_NOW_DISPLAY,
  });
  notifyListeners();
  return { ok: true };
}

export async function toggleDiscussionReaction(postId: string): Promise<void> {
  await wait(120, 200);
  const member = getCurrentMember();
  if (!member) return;
  const post = state.discussions.find((d) => d.id === postId && !d.hidden);
  if (!post) return;
  if (post.likedByIds.includes(member.id)) {
    post.likedByIds = post.likedByIds.filter((id) => id !== member.id);
  } else {
    post.likedByIds.push(member.id);
  }
  notifyListeners();
}

// 8. HOSTING & NATIVE REGISTRATION (P1)
export async function submitHostApprovalRequest(
  orgName: string,
  evidenceUrl: string
): Promise<{ ok: boolean; error?: string }> {
  await wait();
  const member = getCurrentMember();
  if (!member) return { ok: false, error: 'Sign in required.' };
  if (!orgName.trim() || !isValidHttpsUrl(evidenceUrl)) {
    return { ok: false, error: 'Organization name and HTTPS proof link are required.' };
  }
  const existing = state.hostOrgs.find((o) => o.repMemberId === member.id);
  if (existing) {
    existing.name = orgName.trim();
    existing.authorityEvidence = evidenceUrl.trim();
    existing.status = 'pending';
    existing.statusReason = 'Resubmitted for Operations verification.';
    existing.updatedAtDisplay = SIMULATED_NOW_DISPLAY;
  } else {
    state.hostOrgs.unshift({
      id: `org-${Date.now()}`,
      name: orgName.trim(),
      repMemberId: member.id,
      repName: member.name,
      repEmail: member.email,
      authorityEvidence: evidenceUrl.trim(),
      status: 'pending',
      statusReason: 'Submitted for Operations verification.',
      updatedAtDisplay: SIMULATED_NOW_DISPLAY,
    });
  }
  notifyListeners();
  return { ok: true };
}

export async function saveOrPublishHostEvent(input: {
  id?: string;
  title: string;
  mode: EventMode;
  city: string;
  registrationMode: 'external' | 'native';
  registrationUrl: string;
  sourceUrl: string;
  regCloseDisplay: string;
  eventDatesDisplay: string;
  minTeamSize: number;
  maxTeamSize: number;
  description: string;
  publishNow: boolean;
}): Promise<{ ok: boolean; event?: HackathonEvent; error?: string }> {
  await wait();
  const member = getCurrentMember();
  const org = state.hostOrgs.find((o) => o.repMemberId === member?.id);
  if (!member || !org || org.status !== 'approved') {
    return { ok: false, error: 'Only an approved host representative can publish events.' };
  }
  if (input.publishNow) {
    if (!input.title.trim() || !input.description.trim()) {
      return { ok: false, error: 'Title and description are required to publish.' };
    }
    if (!isValidHttpsUrl(input.sourceUrl) || !isValidHttpsUrl(input.registrationUrl)) {
      return { ok: false, error: 'Source and registration URLs must start with https://.' };
    }
    if ((input.mode === 'In-person' || input.mode === 'Hybrid') && !input.city.trim()) {
      return { ok: false, error: 'City / venue is required for In-person and Hybrid events.' };
    }
  }

  if (input.id) {
    const ev = state.events.find((e) => e.id === input.id && e.hostOrgId === org.id);
    if (!ev) return { ok: false, error: 'Event not found in your organization.' };
    ev.title = input.title.trim();
    ev.mode = input.mode;
    ev.city = input.city.trim() || 'Pan-India';
    ev.registrationMode = input.registrationMode;
    ev.nativeIntakeOpen = input.registrationMode === 'native';
    ev.registrationUrl = input.registrationUrl.trim();
    ev.sourceUrl = input.sourceUrl.trim();
    ev.regCloseDisplay = input.regCloseDisplay.trim();
    ev.eventDatesDisplay = input.eventDatesDisplay.trim();
    ev.minTeamSize = input.minTeamSize;
    ev.maxTeamSize = input.maxTeamSize;
    ev.description = input.description.trim();
    ev.status = input.publishNow ? 'published' : 'draft';
    notifyListeners();
    return { ok: true, event: ev };
  }

  const created: HackathonEvent = {
    id: `ev-host-${Date.now()}`,
    code: `HOST-${Math.floor(1000 + Math.random() * 8999)}`,
    title: input.title.trim() || 'Untitled Draft Event',
    organizer: org.name,
    sourceLabel: 'Official',
    sourceUrl: input.sourceUrl.trim() || 'https://ditpune.edu.in/events',
    registrationUrl: input.registrationUrl.trim() || 'https://ditpune.edu.in/register',
    registrationSiteName: input.registrationMode === 'native' ? 'HackAdda Direct Entry' : 'Host Portal',
    registrationMode: input.registrationMode,
    nativeIntakeOpen: input.registrationMode === 'native',
    mode: input.mode,
    city: input.city.trim() || 'Pune',
    eligibility: 'Inter-college · Any student',
    minTeamSize: input.minTeamSize,
    maxTeamSize: input.maxTeamSize,
    regCloseIso: '2026-12-24T23:59:00+05:30',
    regCloseDisplay: input.regCloseDisplay.trim() || '24 Dec, 23:59 IST',
    eventStartIso: '2027-01-08T09:00:00+05:30',
    eventEndIso: '2027-01-09T18:00:00+05:30',
    eventDatesDisplay: input.eventDatesDisplay.trim() || '08–09 Jan 2027',
    status: input.publishNow ? 'published' : 'draft',
    timelineBucket: 'upcoming',
    description: input.description.trim() || 'Draft event created in Host Dashboard.',
    themes: ['Campus Innovation'],
    techTags: ['React', 'Python'],
    rules: ['Follow official organizer handbook.'],
    prizes: 'Unspecified',
    schedule: [{ timeIst: input.regCloseDisplay || '24 Dec, 23:59 IST', label: 'Registration cutoff' }],
    hostOrgId: org.id,
    announcements: [],
  };
  state.events.unshift(created);
  notifyListeners();
  return { ok: true, event: created };
}

export async function hostUpdateEventLifecycle(input: {
  eventId: string;
  action: 'announce' | 'postpone' | 'cancel';
  title: string;
  body: string;
  revisedDates?: string;
}): Promise<{ ok: boolean; error?: string }> {
  await wait();
  const member = getCurrentMember();
  const org = state.hostOrgs.find((o) => o.repMemberId === member?.id && o.status === 'approved');
  const ev = state.events.find((e) => e.id === input.eventId && e.hostOrgId === org?.id);
  if (!org || !ev) {
    return { ok: false, error: 'Approved host authority for this event is required.' };
  }
  if (!input.title.trim() || !input.body.trim()) {
    return { ok: false, error: 'Announcement title and details are required.' };
  }

  ev.announcements.unshift({
    id: `ann-${Date.now()}`,
    title: input.title.trim(),
    body: input.body.trim(),
    publishedAtIst: SIMULATED_NOW_DISPLAY,
    kind:
      input.action === 'announce'
        ? 'update'
        : input.action === 'postpone'
          ? 'postponed'
          : 'cancelled',
  });

  if (input.action === 'postpone') {
    ev.status = 'postponed';
    if (input.revisedDates?.trim()) {
      ev.eventDatesDisplay = input.revisedDates.trim();
      ev.datesPending = false;
    } else {
      ev.eventDatesDisplay = 'Dates pending';
      ev.datesPending = true;
      ev.regCloseDisplay = 'Dates pending';
    }
    state.teams.forEach((t) => {
      if (t.eventId === ev.id && t.status === 'recruiting') t.status = 'paused';
    });
  } else if (input.action === 'cancel') {
    ev.status = 'cancelled';
    ev.nativeIntakeOpen = false;
    state.teams.forEach((t) => {
      if (t.eventId === ev.id) {
        t.status = 'archived';
        t.openings.forEach((o) => (o.status = 'expired'));
      }
    });
    state.requests.forEach((r) => {
      if (r.eventId === ev.id && r.status === 'pending') {
        r.status = 'closed';
        r.statusReason = 'Event cancelled by organizer.';
        r.decidedAtDisplay = SIMULATED_NOW_DISPLAY;
      }
    });
    state.nativeRegistrations.forEach((nr) => {
      if (nr.eventId === ev.id && nr.status === 'submitted') {
        nr.status = 'declined';
        nr.decisionReason = 'Event cancelled by organizer.';
      }
    });
  }

  notifyListeners();
  return { ok: true };
}

export async function submitNativeEntry(input: {
  eventId: string;
  entrantType: 'individual' | 'team';
  teamId?: string;
  consentConfirmed: boolean;
}): Promise<{ ok: boolean; confirmationRef?: string; error?: string }> {
  await wait();
  const member = getCurrentMember();
  if (!member) return { ok: false, error: 'Sign in required for direct registration.' };
  const ev = state.events.find((e) => e.id === input.eventId);
  if (!ev || ev.registrationMode !== 'native' || !ev.nativeIntakeOpen || ev.status !== 'published') {
    return { ok: false, error: 'Direct registration is not open for this event.' };
  }
  if (!input.consentConfirmed) {
    return { ok: false, error: 'Confirm participant consent before submitting.' };
  }
  const dup = state.nativeRegistrations.find(
    (r) => r.eventId === ev.id && r.entrantMemberId === member.id && r.status !== 'withdrawn'
  );
  if (dup) {
    return { ok: false, error: `Already registered (${dup.confirmationRef}).` };
  }
  const team = input.teamId ? state.teams.find((t) => t.id === input.teamId) : undefined;
  if (input.entrantType === 'team') {
    if (!team || team.leaderId !== member.id) {
      return { ok: false, error: 'Only the team leader can submit a team roster.' };
    }
    if (team.members.length < ev.minTeamSize || team.members.length > ev.maxTeamSize) {
      return {
        ok: false,
        error: `Team size (${team.members.length}) must be between ${ev.minTeamSize} and ${ev.maxTeamSize}.`,
      };
    }
  }
  const ref = `REG-${ev.code.slice(0, 3)}-${Math.floor(1100 + Math.random() * 8800)}`;
  state.nativeRegistrations.unshift({
    id: `nreg-${Date.now()}`,
    eventId: ev.id,
    confirmationRef: ref,
    entrantMemberId: member.id,
    entrantName: team ? `${member.name} (${team.name})` : `${member.name} (Solo Entry)`,
    entrantType: input.entrantType,
    teamId: team?.id,
    teamName: team?.name,
    memberNames: team ? team.members.map((m) => m.name) : [member.name],
    consentConfirmed: true,
    status: 'submitted',
    submittedAtDisplay: SIMULATED_NOW_DISPLAY,
  });
  notifyListeners();
  return { ok: true, confirmationRef: ref };
}

export async function decideNativeEntry(
  regId: string,
  decision: 'confirmed' | 'declined',
  reason: string
): Promise<{ ok: boolean; error?: string }> {
  await wait();
  if (!reason.trim()) return { ok: false, error: 'Provide a reason for entry confirmation or decline.' };
  const reg = state.nativeRegistrations.find((r) => r.id === regId);
  if (!reg) return { ok: false, error: 'Entry not found.' };
  reg.status = decision;
  reg.decisionReason = reason.trim();
  notifyListeners();
  return { ok: true };
}

export async function withdrawNativeEntry(regId: string): Promise<{ ok: boolean; error?: string }> {
  await wait();
  const member = getCurrentMember();
  const reg = state.nativeRegistrations.find((r) => r.id === regId);
  if (!member || !reg || reg.entrantMemberId !== member.id) {
    return { ok: false, error: 'Registration not found.' };
  }
  reg.status = 'withdrawn';
  notifyListeners();
  return { ok: true };
}
