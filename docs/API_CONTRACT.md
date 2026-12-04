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
