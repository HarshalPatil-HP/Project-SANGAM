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

- [x] Fix team-member removal, account suspension and restore, and session revocation.
- [x] Extract identity services, request controller, workspace validation and pagination middleware.
- [x] Add pagination to application queues, comments, community opportunities, report queues and notifications.
- [x] Configure Render PORT, start command and health check.
- [x] Serve the built frontend and API from one Render origin and verify SPA fallback against Atlas.
- [x] Run six API tests with the MongoDB integration test enabled and no skipped tests.

1. [ ] Integrate the original styled pages with the live backend. Original routes were restored after a design regression and currently use the prototype store. Live routes retain tested API functionality. Ten original routes render without JavaScript errors.
2. [ ] Supply SMTP credentials and verify actual signup and recovery delivery. SMTP and HTTPS adapters are implemented.
3. [ ] Choose the deployment retention period and configure the maintenance schedule. Physical account erasure is implemented.
4. [x] Add community reactions and bookmarks, organizer participation totals, saved-event reminders and skill-based recommendations.
5. [ ] Run deployment acceptance checks for backups, monitoring, load, accessibility, and end-to-end browser behavior.

See [the README](../README.md) for local setup and [the API contract](API_CONTRACT.md) for implemented endpoints.
