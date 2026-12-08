# QUANTUM AI Website

This directory contains an accessible browser chat client and a Node.js HTTP server.

## Requirements and local checks

Requires Node.js 22 or newer.

```bash
cd website
npm install
npm test
npx playwright install chromium
npm run test:e2e
```

## Run with the existing QUANTUM AI backend

The proxy is designed for the repository's existing Node.js backend. It forwards requests to `POST /v1/generate`, sends `Authorization: Bearer <token>` from the server only, and accepts the backend's JSON `{"text":"..." }` response. The browser never receives the backend access token.

Set these variables on the website hosting service:

- `BACKEND_URL`: backend origin, for example `https://astraquantum-ai.onrender.com`.
- `BACKEND_APP_ACCESS_TOKEN`: the exact 64-character lowercase hexadecimal `APP_ACCESS_TOKEN` already configured on the QUANTUM AI backend. This is a private server-side secret. Do not paste it into source code, browser settings, or chat.

The existing backend README documents `APP_ACCESS_TOKEN` and the required format. The website's `BACKEND_APP_ACCESS_TOKEN` must match that existing value exactly. The integration has been checked against the backend source contract, but the secret value is intentionally not readable through the Render integration; configure it in the Render Dashboard's website service Environment page before enabling live chat.

Start locally:

```bash
BACKEND_URL=https://your-backend.example BACKEND_APP_ACCESS_TOKEN=64_character_private_token npm start
```

## Security and integration boundaries

- The backend URL must use HTTPS (localhost is allowed for development).
- The backend token is validated server-side and is never included in HTML or client JavaScript.
- The server limits request and upstream response sizes, applies request validation, and sends security headers.
- The backend applies its own private-token authentication and per-IP rate limiting.
- The website does not enable browser-to-backend CORS; browser traffic terminates at the website server, which makes the authenticated server-to-server request.
- Browser acceptance tests use a local fake API. They do not call Groq or production services.
- Do not configure the website as live-connected until the matching secret has been added and a live health/chat smoke test succeeds.

## Deployment

Deploy this directory as a Node.js web service with root directory `website`, build command `npm install`, and start command `npm start`. Add the two environment variables above in the hosting provider's secret settings. Keep the existing Android backend service and its secrets unchanged.
