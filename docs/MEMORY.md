# Project memory

## Latest milestone
Brevo HTTPS email delivery is implemented and tested with a substituted provider response. Configure BREVO_API_KEY, verified BREVO_FROM_EMAIL, and DEMO_EMAIL_VERIFICATION=false for actual delivery. Email links open the original auth UI for verification and password reset.
Original UI store now loads /api/v1/ui/state and delegates account, profile, bookmarks, teams, recruitment, reports, organizer, community and registration changes to APIs. It starts empty rather than loading fixtures. Demo role-switching controls are hidden. Original signup/demo verification/session persistence and host publishing/Explore reload passed in Edge against an isolated MongoDB database. Render needs DEMO_EMAIL_VERIFICATION=true for the requested email-free college demo.
Original page components and AppShell restored after the user reported the design regression. Original routes use the prototype store. Live APIs remain reachable from /account, /live-events and /live-community. Integrating the original components with those APIs remains pending. Ten original routes rendered in Edge without JavaScript errors.
Audit gap fixes add team removal, account suspension, pagination middleware, identity services, a workspace request controller and dedicated validators. Render configuration serves frontend and API from one origin. Six tests passed on the local replica set. Atlas and deployment startup smoke checks passed. SMTP has code support but no configured credentials or real delivery result.
Atlas startup, indexes, readiness and catalogue reads verified. SMTP adapter added. Main routes and navigation now use live API screens. SMTP credentials are required to verify real mail delivery.
Community marks, organizer totals and opt-in recommendations are live APIs. The maintenance command sends deadline reminders and can erase accounts after the configured retention period.
Added roster-specific registration consent, atomic team registration, member discussions, opening edits, and host intake and schedule APIs.
The college demo supports organizer approval and revocation, hosted events, individual native registration, opportunity sharing, and notifications. Use `/live-community` and the dedicated demo account script. Live replica-set tests cover organizer approval and revocation alongside concurrent recruitment.

MongoDB workspace APIs support curated events, saved events, transactional recruitment, reports, and account deletion intake. React `/live-events` uses live catalogue and recruitment APIs. The original prototype routes still use fixture data. Database concurrency is covered by an opt-in replica-set test.

## Current state
Express and MongoDB bootstrap, health endpoints, public catalogue reads, and login/session/logout for verified accounts are implemented. React still uses the prototype store.

## Completed
HTTP checks cover health, catalogue pagination, search validation and public visibility filters.

## In progress
MVP backend. Identity, event curation and team workflows remain pending.

## Important decisions
MongoDB replaces the relational design. Use transaction-capable deployment and scoped application authorization.

## Important constraints
Do not import prototype accounts or passwords. Only published catalogue fields may leave public routes.

## Known issues
Live database and mail delivery have not been verified. No MongoDB connection or mail provider is configured in the workspace.

## Next actions
Verify the React account portal with live MongoDB and mail delivery, then implement event curation, saved events and recruitment. Verification and password recovery use 30-minute single-use digests and an HTTPS delivery adapter. Password recovery invalidates existing sessions. The account portal lives at `/account`; team and dashboard pages still use prototype state.

## Important files
`backend/src/app.js` composes routes. `backend/src/repositories/events.js` restricts catalogue reads. `docs/API_CONTRACT.md` records HTTP behavior.
