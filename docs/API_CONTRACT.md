# Api contract

Planned API prefix is /api/v1. The frontend currently calls store functions directly and has no HTTP contract. Preserve its user journeys while replacing fixture identity and mutations with asynchronous requests. Intended resource groups are auth/session, profiles, events/saves, teams/openings/requests and reports. Implemented unauthenticated GET `/api/v1/health/live` and GET `/api/v1/health/ready`. Both return HTTP 200 with `{success:true,data:{status}}` when healthy. Readiness returns 503 `NOT_READY` when MongoDB is unavailable or lacks the required topology. Business endpoints are pending. The authenticated session supplies actor identity. See ERROR_HANDLING.md for the proposed error envelope.

# Public event catalogue

GET `/api/v1/events` accepts optional `q`, `city`, `mode`, `page`, and `limit`. Mode is Online, Hybrid or In-person. Page defaults to 1 (maximum 1000), and limit defaults to 20 (maximum 50). Search is literal and case insensitive across title, organizer, themes and technology tags. Results sort by start timestamp, then ID, and return `{success:true,data:{items,page,limit,hasNext}}`.

GET `/api/v1/events/:id` returns `{success:true,data:event}`. Both endpoints allow visitors, hide draft and hidden records, and return 400 for invalid input. Detail returns 404 for unavailable records.
# Session endpoints

`POST /api/v1/auth/login` accepts email and password for a verified account. It returns account ID and name and sets an HttpOnly session cookie. `GET /api/v1/auth/session` returns the same account fields with a live cookie. `POST /api/v1/auth/logout` revokes the cookie's session and returns 204. POST requests require the configured `WEB_ORIGIN`. Invalid credentials or expired sessions return 401. Login throttling returns 429 with Retry-After.
# Own profile

`GET /api/v1/auth/profile` returns the current member's ID, name, college, introduction, availability and skills. `PATCH /api/v1/auth/profile` accepts a nonempty subset of the five editable fields. It requires the session cookie and configured origin. Name is required when supplied. Skills accept at most 20 nonblank strings of 50 characters each. Unknown fields return 400. Both endpoints return 401 for an inactive session or account.
# Registration and verification

`POST /api/v1/auth/register` accepts `name`, `email` and `password` (12 characters minimum, 256 bytes maximum). It normally returns 202 without account details or a token. `POST /api/v1/auth/verify` accepts `token`, returns 204 once, and returns 400 for invalid, expired or consumed tokens. Both require the configured origin and are rate limited. Delivery requires an HTTPS endpoint accepting a Bearer-authenticated JSON POST with `email` and `verificationUrl`. Registration returns 503 if delivery is not configured or an attempted delivery fails.
# Password recovery

`POST /api/v1/auth/password-reset` accepts an email and returns 202 with the same body for known and unknown accounts. The delivery endpoint receives `email` and `resetUrl`. `POST /api/v1/auth/password-reset/confirm` accepts the link token and a replacement password. It returns 204 and revokes older sessions on success, or 400 for an invalid, expired or consumed token.
# MVP workspace

Routes below are under `/api/v1`. Member writes require the session cookie and configured origin. Operator routes require the stored operator role.

| Method and path | Input and result |
| --- | --- |
| GET /me/saved-events | Saved event IDs |
| PUT or DELETE /me/saved-events/:eventId | Bookmark or remove, 204 |
| GET /teams and GET /teams/:teamId | Public catalogue, optional eventId filter on list. Detail includes open positions. |
| POST /teams | eventId, name, description, capacity. Returns ID, 201. |
| POST /teams/:teamId/openings | Leader supplies title, skill, seats and UTC closesAt. Returns ID, 201. |
| POST /teams/:teamId/openings/:openingId/requests | Applicant supplies introduction. Returns ID, 201. |
| GET /me/join-requests and GET /teams/:teamId/join-requests | Own application history or leader's queue |
| POST /teams/:teamId/join-requests/:requestId/decision | Leader supplies decision as accepted or declined |
| POST /join-requests/:requestId/withdraw | Withdraw own pending request, 204 |
| GET /me/teams and GET /teams/:teamId/roster | Active memberships or same-team roster. Coordination links appear only in own teams. |
| PATCH /teams/:teamId/coordination | Leader supplies HTTPS url, 204 |
| POST /teams/:teamId/transfer | Leader supplies current member accountId, 204 |
| POST /teams/:teamId/leave and POST /teams/:teamId/archive | Non-leader leaves or leader archives, 204 |
| DELETE /me/account | confirm true. Hides account and revokes sessions, 204. |
| POST /ops/events | title, organizer, description, registrationSiteName, HTTPS sourceUrl and registrationUrl, UTC regOpenIso, regCloseIso, eventStartIso and eventEndIso, timeZone, mode, city, eligibility, minTeamSize, maxTeamSize and reason. Returns ID, 201. |
| PATCH /ops/events/:eventId | title, description, registrationUrl or status with reason, 204 |
| POST /events/:eventId/reports | Report reason, 201 |
| GET /ops/reports | Open report queue |
| POST /ops/reports/:reportId/resolve | action hide or dismiss and reason, 204 |

Invalid input returns 400. Missing sessions return 401, denied actions return 403 or scoped 404, and current-state or uniqueness conflicts return 409.
# Community, hosting and notifications

Routes below are under `/api/v1`. State changes use the session cookie and require the configured origin.

| Method and path | Input and result |
| --- | --- |
| GET /community/opportunities | Public shared opportunities |
| POST /community/opportunities | title, description and HTTPS sourceUrl, 201 |
| POST /ops/opportunities/:opportunityId/hide | Operator supplies reason, 204 |
| POST /organizers/applications | organization and HTTPS evidenceUrl, 201 |
| GET /organizers/me | Current user's application state |
| GET /ops/organizers | Pending organizer applications, operator only |
| POST /ops/organizers/:applicationId/decision | Operator supplies approved, rejected or revoked as decision, and reason, 204 |
| GET and POST /host/events | Own hosted events or publish using the same fields as operator publishing. Organization is derived from the grant. Optional registrationMode native enables individual registration. |
| PATCH /host/events/:eventId | Authorized host supplies announcement title, body and kind update, postponed or cancelled, 204 |
| GET /host/events/:eventId/registrations | Own event registrations, approved host only |
| POST /events/:eventId/registrations | confirm true. Registers the signed-in member individually, 201. |
| DELETE /events/:eventId/registrations/me | Withdraw own registration, 204 |
| GET /me/registrations | Own registration records |
| GET /me/notifications | Latest 100 notifications for signed-in member |
| POST /me/notifications/read | Mark own notifications read, 204 |
# Team registration and discussions

`PUT /api/v1/teams/:teamId/registration-consent` accepts `confirm: true` for the current roster. DELETE on the same route withdraws pending consent. `POST /api/v1/teams/:teamId/registration` requires a leader and current consent from all active members. Each participant is registered in the same transaction. Individual withdrawals from a team registration withdraw the whole entry. A changed roster requires new consent.

`PATCH /api/v1/teams/:teamId/openings/:openingId` accepts optional title, skill, closesAt, seats or close. Seats are remaining seats. Only the leader can edit. Closing also closes pending requests.

`PATCH /api/v1/host/events/:eventId/intake` accepts an open boolean for a published native event. `PATCH /api/v1/host/events/:eventId/schedule` accepts ordered UTC registration and event dates and can resume a postponed event.

GET and POST `/api/v1/community/opportunities/:opportunityId/comments` list or add discussion comments. POST accepts text up to 1500 characters. DELETE `/api/v1/community/comments/:commentId` hides a comment for its author or an operator.
# Community preferences and participation reporting

PUT or DELETE `/api/v1/community/opportunities/:opportunityId/reaction` or `/bookmark` adds or removes the member's mark. GET `/api/v1/me/community-marks` returns marks for visible posts. GET and PATCH `/api/v1/me/preferences` read and update boolean reminders and recommendations preferences. GET `/api/v1/me/recommendations` returns up to 20 live openings matching the member's skills when opted in. GET `/api/v1/host/events/:eventId/analytics` counts current native participants, distinct entries, and team entries for the authorized host.
# Audit gap fixes

DELETE `/api/v1/teams/:teamId/members/:accountId` requires the team's leader and a reason. It ends membership, frees capacity, clears pending registration consent and audits the action. The leader must transfer leadership to leave.

PATCH `/api/v1/ops/accounts/:accountId/suspension` accepts a suspended boolean and reason. Operators can suspend or restore another account. Both actions revoke existing sessions.

Application history, leader application queues, comments, public opportunities, report queues and notifications accept positive page and limit query parameters. Limit is capped at 100. Responses preserve their existing array format.
# Original UI integration

GET `/api/v1/ui/state` returns the original UI's normalized state. Public users receive published events, public team rosters and community posts. A valid session adds the current account, its saves, applications, notifications, registrations, organization application and authorized host or operator records. It excludes password hashes, session secrets and other members' email addresses.

POST `/api/v1/auth/resend-verification` accepts email and issues a new challenge subject to rate limiting.

`DEMO_EMAIL_VERIFICATION=true` explicitly enables college-demo verification. Signup and resend responses include a single-use challenge which the original inbox button submits to the normal verification endpoint. This mode verifies the database account and the original signup flow signs in after verification. Disable this setting when using real SMTP.

POST `/api/v1/host/events/ui` accepts the original editor fields with ISO regCloseIso, eventStartIso and eventEndIso, and publishNow for draft or publication. PATCH `/api/v1/host/events/:eventId/registrations/:registrationId` allows the authorized host to confirm or decline an entry with a reason.
