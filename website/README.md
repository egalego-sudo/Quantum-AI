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

The proxy forwards requests to the existing backend's `POST /v1/generate` endpoint, sends `Authorization: Bearer <token>` from the server only, and accepts its JSON `{"text":"..." }` response. The browser never receives the backend access token.

Set these variables on the website hosting service:

- `BACKEND_URL`: backend origin, for example `https://astraquantum-ai.onrender.com`.
- `BACKEND_APP_ACCESS_TOKEN`: the dedicated 64-character lowercase hexadecimal `WEBSITE_API_TOKEN` configured on the QUANTUM AI backend. It is separate from the Android app's `APP_ACCESS_TOKEN`.

Set `WEBSITE_API_TOKEN` on the existing backend service and `BACKEND_APP_ACCESS_TOKEN` on the website service to the same value. Generate a strong value with `openssl rand -hex 32`. This token authorizes only `POST /v1/generate`; it does not authorize research, memory, quantum, agent, account, or admin routes. It does not rotate or replace the Android app token.

The secret value must remain in Render's private Environment settings. Never paste it into source code, browser settings, or chat. The existing backend code and the website proxy both validate the exact 64-character lowercase hexadecimal format.

## Local run

```bash
BACKEND_URL=https://your-backend.example BACKEND_APP_ACCESS_TOKEN=64_character_private_token npm start
```

## Security and deployment

- The backend URL must use HTTPS (localhost is allowed for development).
- The private website token is validated server-side and is never included in HTML or client JavaScript.
- The server limits request and upstream response sizes, validates prompts, and sends security headers.
- The backend applies its own per-IP rate limit and constant-time token comparison.
- Browser requests terminate at the website server; the website makes the authenticated server-to-server request, so browser CORS is not needed.
- Browser acceptance tests use a local fake API. They do not call Groq or production services.
- Deploy as a Node.js web service with root directory `website`, build command `npm install`, and start command `npm start`. Add the two environment variables in Render's private Environment settings before expecting live chat to work.
- Keep the existing Android backend service and its `APP_ACCESS_TOKEN` unchanged.
