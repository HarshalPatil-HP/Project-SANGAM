# Changelog

## 2026-12-04
Added backend context and requirements. Confirmed MongoDB and added the Express bootstrap, database readiness and HTTP integration test.

Added public event list and detail reads with bounded pagination, literal searching and a public field allowlist.
Added password recovery and a React account portal with same-origin API requests. Password resets revoke sessions issued before the reset.
Added transactional MVP workspace endpoints, a MongoDB concurrency integration test and the live events UI.
Added organizer approval and hosting, individual event registration, community sharing, transactional in-app notifications, and local demo account provisioning.
Added team consent and registration, community comments, opening edits, and host intake and schedule management.
Added engagement endpoints, organizer participation counts and the reminder and account-erasure maintenance job.
Verified Atlas indexes and readiness, added SMTP delivery, and connected normal navigation and detail routes to live APIs.
Fixed audit gaps for member removal, operator suspension, pagination, and deployment startup. Extracted identity services, workspace request control and validation. Verified the Render-style combined app against Atlas.
Restored the original AppShell and all original page routes after a visual regression. Retained separate live backend routes and the Vercel API proxy.
Connected the original styled pages to normalized backend state and server mutations. Added explicit email-free demo verification, original host editor persistence, roster consent, and private-state isolation checks.
Added Brevo HTTPS email delivery and real email verification/reset link handling in the original auth screen.
