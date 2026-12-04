# Todo

- [x] Inspect PRD, architecture PDF and prototype identity/store.
- [x] Create 14 backend context files.
- [x] Select MongoDB in DEC-001.
- [x] Implement Express bootstrap, MongoDB readiness and JSON errors.
- [ ] Verify readiness and transaction behavior against a live replica set.
- [ ] Implement account, session and scoped policy.
- [ ] Implement event, recruitment, reporting and audit flows with concurrency checks.
- [ ] Connect React and verify end-to-end before enabling production traffic.

- [x] Implement public catalogue list and detail HTTP APIs.
- [ ] Add catalogue indexes and verify against MongoDB with curated records.
# Authentication milestone

- [x] Implement password checking, opaque session cookies, logout and login throttling.
- [x] Implement registration and single-use email verification APIs.
- [x] Connect signup, verification, recovery, login and profile editing in the React account portal.
- [x] Implement password recovery and revoke prior sessions when reset completes.
- [ ] Verify the account portal against live MongoDB and email delivery.
- [ ] Implement account deletion and scoped resource authorization.
# Workspace milestone

- [x] Add MongoDB event curation, bookmarks, team creation and recruitment decisions.
- [x] Add event reporting, basic operator moderation and account deletion intake.
- [x] Connect live React event browsing and recruitment flows.
- [ ] Finish opening editing, deadlines, retention processing, report operations and migrate all prototype pages to the live APIs.
- [ ] Implement organization approvals, community posts, native registrations and notifications.
- [ ] Configure external email delivery and verify a deployed signup/recovery loop.
