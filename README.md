<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

## Account backend

Install dependencies with `npm ci`. Copy `.env.example` to `.env` and set `MONGODB_URI` to a MongoDB replica set or sharded cluster. Set `WEB_ORIGIN` to the exact frontend origin. To send account mail, configure `VERIFICATION_DELIVERY_URL` and `VERIFICATION_DELIVERY_KEY` for an HTTPS service that accepts the payloads documented in [the API contract](docs/API_CONTRACT.md).

Run `npm run dev:api` and `npm run dev` in separate terminals and open `/account` in the frontend. Vite forwards `/api` to the backend. For deployment, serve the built frontend and forward `/api` to `npm run start:api` under the same HTTPS origin. Run `npm run test:api` for HTTP checks and `npm run lint` for TypeScript checks.

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/e10fe518-3591-4e4f-b03e-f596243b1db8

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`
