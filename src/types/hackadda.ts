export type UserRole = 'visitor' | 'member' | 'leader' | 'host' | 'operator';

export type SourceLabel = 'Official' | 'Curated' | 'Community';

export type EventStatus =
  | 'draft'
  | 'published'
  | 'completed'
  | 'closed'
  | 'postponed'
  | 'cancelled'
  | 'hidden';

export type EventMode = 'In-person' | 'Hybrid' | 'Online';

export type RegistrationMode = 'external' | 'native';

export interface EventScheduleItem {
  timeIst: string;
  label: string;
}

export interface EventAnnouncement {
  id: string;
  title: string;
  body: string;
  publishedAtIst: string;
  kind: 'update' | 'postponed' | 'cancelled';
}

export interface HackathonEvent {
  id: string;
  code: string;
  title: string;
  organizer: string;
  sourceLabel: SourceLabel;
  sourceUrl: string;
  registrationUrl: string;
  registrationSiteName: string;
  registrationMode: RegistrationMode;
  nativeIntakeOpen: boolean;
  mode: EventMode;
  city: string;
  eligibility: string;
  minTeamSize: number;
  maxTeamSize: number;
  regCloseIso: string;
  regCloseDisplay: string;
  eventStartIso: string;
  eventEndIso: string;
  eventDatesDisplay: string;
  status: EventStatus;
  timelineBucket: 'upcoming' | 'ongoing' | 'completed';
  description: string;
  themes: string[];
  techTags: string[];
  rules: string[];
  prizes: string;
  schedule: EventScheduleItem[];
  hostOrgId?: string;
  contributorName?: string;
  datesPending?: boolean;
  announcements: EventAnnouncement[];
  correctionNote?: string;
}

export interface MemberProfile {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  password: string;
  college: string;
  experience: 'Beginner-friendly' | 'Intermediate' | 'Advanced';
  introduction: string;
  skills: string[];
  interests: string[];
  availability: string;
  portfolioUrl: string;
  role: UserRole;
  isSuspended: boolean;
  hiddenByDeletion: boolean;
  deletionRequestedAt?: string;
  retentionDeadline?: string;
}

export interface TeamMember {
  memberId: string;
  name: string;
  college: string;
  roleLabel: string;
  skills: string[];
  isLeader: boolean;
  joinedAtDisplay: string;
}

export interface TeamOpening {
  id: string;
  teamId: string;
  roleTitle: string;
  neededSkill: string;
  seatsAllocated: number;
  experience: 'Beginner-friendly' | 'Intermediate' | 'Any level';
  mode: EventMode;
  availability: string;
  cutoffIso: string;
  cutoffDisplay: string;
  status: 'open' | 'paused' | 'filled' | 'expired';
}

export interface Team {
  id: string;
  code: string;
  eventId: string;
  name: string;
  description: string;
  targetSize: number;
  status: 'recruiting' | 'paused' | 'full' | 'archived';
  coordinationLink: string;
  leaderId: string;
  members: TeamMember[];
  openings: TeamOpening[];
  representedSkills: string[];
  missingSkills: string[];
  removedMemberIds: string[];
  projectLinks: string[];
}

export type RequestStatus = 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'closed';

export interface JoinRequest {
  id: string;
  teamId: string;
  openingId: string;
  eventId: string;
  applicantId: string;
  introduction: string;
  status: RequestStatus;
  statusReason?: string;
  createdAtDisplay: string;
  decidedAtDisplay?: string;
}

export interface ReportCase {
  id: string;
  caseRef: string;
  targetType: 'event' | 'team' | 'profile' | 'discussion';
  targetId: string;
  targetTitle: string;
  reason: string;
  evidenceUrl: string;
  reporterIds: string[];
  status: 'open' | 'resolved';
  urgency: 'URGENT' | 'STANDARD';
  assignedTo: string;
  listedFact: string;
  sourceEvidence: string;
  dispositionNote?: string;
  dispositionAction?: string;
  createdAtDisplay: string;
  resolvedAtDisplay?: string;
}

export interface HostOrganization {
  id: string;
  name: string;
  repMemberId: string;
  repName: string;
  repEmail: string;
  authorityEvidence: string;
  status: 'approved' | 'pending' | 'rejected' | 'revoked';
  statusReason: string;
  updatedAtDisplay: string;
}

export interface NativeRegistration {
  id: string;
  eventId: string;
  confirmationRef: string;
  entrantMemberId: string;
  entrantName: string;
  entrantType: 'individual' | 'team';
  teamId?: string;
  teamName?: string;
  memberNames: string[];
  consentConfirmed: boolean;
  status: 'submitted' | 'confirmed' | 'declined' | 'withdrawn';
  decisionReason?: string;
  submittedAtDisplay: string;
}

export interface CommunitySubmission {
  id: string;
  title: string;
  organizer: string;
  sourceUrl: string;
  registrationUrl: string;
  mode: EventMode;
  city: string;
  regCloseDisplay: string;
  eventDatesDisplay: string;
  submitterId: string;
  submitterName: string;
  status: 'approved' | 'pending_review' | 'linked_existing' | 'rejected';
  matchedEventId?: string;
  reviewNote?: string;
  createdAtDisplay: string;
}

export interface DiscussionComment {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAtDisplay: string;
}

export interface DiscussionPost {
  id: string;
  eventId: string;
  authorId: string;
  authorName: string;
  title: string;
  body: string;
  createdAtDisplay: string;
  likedByIds: string[];
  hidden: boolean;
  comments: DiscussionComment[];
}

export interface AppNotification {
  id: string;
  recipientId: string;
  title: string;
  detail: string;
  linkTo: string;
  createdAtDisplay: string;
  read: boolean;
}
