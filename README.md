<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

## Account backend

For real email delivery on Render Free, create a Brevo API key and verified sender, then set `BREVO_API_KEY`, `BREVO_FROM_EMAIL`, and optionally `BREVO_FROM_NAME`. Set `DEMO_EMAIL_VERIFICATION=false` and keep `WEB_ORIGIN=https://sangam-one.vercel.app`. The adapter sends HTTPS transactional emails and links open the original auth screen. Test sender delivery after configuring the account.

The original styled routes now use the backend through `/api/v1/ui/state` and the domain APIs. For the college demo, set `DEMO_EMAIL_VERIFICATION=true` on Render. Users sign up in the original auth screen and click its demo inbox verification button. The challenge is verified server-side and the account persists in MongoDB. Keep this explicit demo setting disabled for real email-based verification.

SMTP delivery accepts `SMTP_HOST`, `SMTP_PORT` (587 or 465), `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM` in the ignored `.env`. For Gmail use an app password. Configure `WEB_ORIGIN` to the URL users open so verification and recovery links reach the correct site. The normal navigation now opens the live backend screens.

Run `npm run maintenance` periodically to deliver in-app reminders for saved events closing within 24 hours. Account erasure is disabled until you configure `ACCOUNT_RETENTION_DAYS` (1–3650). When enabled, the job permanently removes due accounts and cleans associated personal records. It retains historical audit IDs. Use the selected retention policy for backups separately.

Install dependencies with `npm ci`. Copy `.env.example` to `.env` and set `MONGODB_URI` to a MongoDB replica set or sharded cluster. Set `WEB_ORIGIN` to the exact frontend origin. To send account mail, configure `VERIFICATION_DELIVERY_URL` and `VERIFICATION_DELIVERY_KEY` for an HTTPS service that accepts the payloads documented in [the API contract](docs/API_CONTRACT.md).

Run `npm run dev:api` and `npm run dev` in separate terminals and open `/account` in the frontend. Vite forwards `/api` to the backend. For deployment, serve the built frontend and forward `/api` to `npm run start:api` under the same HTTPS origin. Run `npm run test:api` for HTTP checks and `npm run lint` for TypeScript checks.

Open `/live-events` for the MongoDB catalogue and team recruitment. An existing verified account needs the stored `operator` role before it can publish through the operator API. Assign that role through trusted database administration for your environment. The application provides no public role assignment.

Set `MONGODB_TEST_URI` to a dedicated test replica set before running `npm run test:api` to include the concurrency test. The test creates and drops its own randomly named database.

For a college demo without an email provider, use a separate database whose name starts with `hackadda_demo`. Set `DEMO_EMAIL`, `DEMO_PASSWORD` (at least 12 characters) and `DEMO_ROLE` (`member` or `operator`) in the shell or ignored `.env`, then run `npm run demo:account` for each demo account. Sign in at `/account`. Open `/live-events` for team recruitment and `/live-community` for sharing, organizer approval, event publishing, and notifications.

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/e10fe518-3591-4e4f-b03e-f596243b1db8

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`
