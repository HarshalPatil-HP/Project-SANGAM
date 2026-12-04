# Deployment

Current frontend commands are npm ci, npm run dev, npm run lint and npm run build. Existing .env.example contains placeholders. Copy `.env.example` to `.env` and set `MONGODB_URI` to a replica-set or sharded-cluster connection string. `MONGODB_DATABASE` defaults to `hackadda` and `API_PORT` to `4000`. Run `npm run dev:api` locally, `npm run start:api` for the server, and `npm run test:api` for HTTP checks. Configure readiness using `/api/v1/health/ready`. Deployment must supply a database with transactions, TLS, managed secrets, email delivery and backup/restore. Expose separate liveness and dependency readiness checks. Monitor critical requests, outbox age and roster integrity.
# Render

The root `render.yaml` defines a Node 24 service with `npm ci --include=dev && npm run build`, `npm start`, and readiness at `/api/v1/health/ready`. Render's PORT takes precedence over API_PORT. SERVE_FRONTEND enables the built SPA so account cookies and API calls use one origin. Set WEB_ORIGIN to the exact public HTTPS service URL. Supply MongoDB and SMTP credentials through Render environment settings.

Atlas startup, index creation, PORT precedence, event catalogue and SPA fallback were verified locally. The Render account deployment, actual SMTP mailbox delivery, backup restoration and deployment monitoring still need external configuration and verification.
