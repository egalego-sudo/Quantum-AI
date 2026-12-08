# QUANTUM AI Website

This directory contains a small, accessible browser chat client and a Node.js HTTP server.

## Local checks

Requires Node.js 22 or newer.

```bash
cd website
npm install
npm test
npx playwright install chromium
npm run test:e2e
```

## Run

Set `BACKEND_URL` to the origin of a backend that implements `POST /v1/generate` and accepts JSON `{"prompt":"..." }`. The response must be JSON containing a non-empty `answer`, `response`, `output`, or `text` string.

```bash
BACKEND_URL=https://your-backend.example npm start
```

The backend URL is supplied at runtime; no credentials or API keys belong in browser code or this repository. Without `BACKEND_URL`, the server starts only when configured directly and exits with a clear configuration error.

## Integration boundary

The website currently assumes the API contract above. The QUANTUM AI backend's deployed route, authentication requirements, and request/response schema have not yet been independently verified against this website adapter. Do not publish the site as a live AI-connected service until that contract and any required server-side authentication are confirmed.

The browser tests use a local fake API and do not call Groq, Render, or production services.
