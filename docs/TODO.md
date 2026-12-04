# Backend delivery checklist

## Implemented and checked

- [x] Express startup, MongoDB readiness, indexes, and central JSON errors.
- [x] Account signup, email verification contract, sign-in, logout, recovery, profile editing, and deletion intake.
- [x] Public event search, curated publishing, saved events, event reports, and operator review.
- [x] Team creation, opening edits, applications, decisions, roster access, private coordination, and team lifecycle APIs.
- [x] Organizer approval and revocation, event publishing, announcements, intake and schedule controls.
- [x] Individual and team registrations with fresh roster-specific consent and transactional uniqueness.
- [x] Community opportunity posts and discussion, in-app notifications, and audit records.
- [x] React live account, catalogue, recruitment, community, hosting, and operator review screens.
- [x] Local MongoDB tests for competing acceptance, organizer permissions, native registrations and discussion.
- [x] Demo account provisioning, API contract, and setup instructions.

## Remaining before full PRD sign-off

1. [x] Verify login, profile editing, community publishing, and bookmarks in a real browser. Live team controls include roster, leadership transfer, coordination, leave/archive and saved-event history. Legacy prototype routes remain available alongside the live workspace.
2. [ ] Verify account email links against a configured HTTPS email adapter and deployment origin. Use demo accounts for local evaluation without mail.
3. [ ] Choose the deployment retention period and configure the maintenance schedule. Physical account erasure is implemented.
4. [x] Add community reactions and bookmarks, organizer participation totals, saved-event reminders and skill-based recommendations.
5. [ ] Run deployment acceptance checks for backups, monitoring, load, accessibility, and end-to-end browser behavior.

See [the README](../README.md) for local setup and [the API contract](API_CONTRACT.md) for implemented endpoints.
