# Quantum AI backend

Node.js HTTP service that keeps the Groq API key on the server, never in the Android APK.

## Requirements and configuration

- Node.js 20.16 or newer (required by the pinned pdf-parse 2.x package).
- Set `GROQ_API_KEY` in the hosting provider's secret/environment settings.
- Set `APP_ACCESS_TOKEN` as a separate private secret: exactly 64 lowercase hexadecimal characters (generate with `openssl rand -hex 32`). Enter the same value in QUANTUM AI Settings. It is not the Groq API key.
- Optional:
  - `GROQ_MODEL` (default: `openai/gpt-oss-20b`)
  - `GROQ_VISION_MODEL` (default: `qwen/qwen3.8-27b`)
  - `PORT` (default: `8080`)
  - `API_MAX_REQUESTS_PER_MINUTE` (default: `20` for ordinary generation routes).\n  - `API_MAX_USER_REQUESTS_PER_MINUTE` (default: `60`; authenticated-account ceiling across route classes).\n  - `RATE_LIMIT_REDIS_REST_URL` and `RATE_LIMIT_REDIS_REST_TOKEN` (configure both to enable the shared Redis sliding-window limiter; use an HTTPS Upstash/Redis REST endpoint and keep its token in Render secrets).
  - `ALLOWED_ORIGINS` (comma-separated exact origin allowlist for browser CORS; unset means no browser origin is allowed. Native Android requests do not rely on browser CORS.)

Do not commit Groq keys, app access tokens, IBM credentials, or a local `.env` file. Keep all secret values only in Render's private Environment settings.

## Run locally

```sh
npm install
export GROQ_API_KEY="your Groq key"
export APP_ACCESS_TOKEN="$(openssl rand -hex 32)"
npm start
```

Copy that generated `APP_ACCESS_TOKEN` into QUANTUM AI Settings. For Render, store the same 64-character value as a private environment secret; never commit it.

## Health check

- `GET /health` returns the provider and configured model identifiers. It does not expose the API key.

## Generate API

- `POST /v1/generate`
- JSON body: `{"prompt":"Your question"}`
- For image analysis, also provide `mimeType` and base64-encoded `base64` fields.
- Supported image MIME types: `image/jpeg`, `image/png`, `image/webp`.
- PDF MIME type `application/pdf` is accepted for server-side selectable-text extraction (up to 60 pages and 80,000 extracted characters). The Android app separately attempts on-device Latin/Devanagari OCR for scanned PDFs (up to 60 pages and 80,000 characters); direct backend API calls do not perform OCR.
- Response: `{"text":"..."}`

The `/v1/analyze` route is also accepted by the server and uses the same request handler.

## Research API

- `POST /v1/research`
- JSON body: `{"query":"research topic"}`
- Searches six public knowledge/scholarly sources in parallel: OpenAlex, Crossref, Europe PMC, arXiv, Semantic Scholar and Wikipedia. Semantic Scholar is a metadata/abstract index and may rate-limit unauthenticated requests. Research HTTP requests use an explicit HTTPS host allowlist and manually validate each redirect; Groq and IBM API calls reject redirects.
- Deduplicates and ranks indexed records; up to 24 records are returned to the client, while the compact synthesis stage uses at most the top 8 evidence records.
- Attempts full-text retrieval for up to three Europe PMC Open Access records and up to two arXiv HTML records, subject to availability and timeouts. A failed or unavailable full-text fetch remains labeled as abstract/metadata only.
- Up to 12 DOI-bearing results are independently looked up in Crossref; the returned title is compared with the indexed title. The API returns `doi_verified`, `doi_verification`, `crossref_title`, and title similarity per source. Missing DOI records, lookup failures, missing titles, and title mismatches have distinct statuses. A title match verifies only the Crossref DOI record/title match; it does not prove that every citation field or the paper's claims are correct.
- Research runs in explicit phases: source discovery/ranking, Crossref DOI record and title verification, bounded open-access full-text retrieval, then compact evidence synthesis. The pipeline metadata lists these phases and DOI status counts. The report asks for claim-level evidence classification: `SUPPORTED`, `PARTLY SUPPORTED`, `CONTRADICTED`, or `UNVERIFIED`, with source IDs and evidence level. This is model-assisted classification, not independent peer review or a guarantee of correctness.
- Response fields include `text`, `sources`, and `research_meta`. Metadata reports source counts/types, which source types returned full text, coverage limitations, and how many records include an abstract or full text.
- The Android client allows up to 150 seconds for this research request.
- This is a bounded indexed-source search, not exhaustive internet search or a guarantee that every source, paper, or claim has been found. arXiv records are preprints unless their publication status is independently confirmed; Wikipedia is a tertiary source. Users should inspect primary sources and cited evidence.

## Cost-conscious research behavior

- The current Deep Research route uses public endpoints from Wikipedia, Crossref, OpenAlex, Europe PMC, arXiv and Semantic Scholar, performs bounded Crossref DOI/title checks, then uses the already-configured Groq model to synthesize the retrieved records. No additional search-provider API key is required by this route.
- This is bounded source retrieval, not general-purpose browser automation. Public endpoints have their own availability, terms and rate limits; Groq inference remains subject to the user's existing Groq plan, quota and any applicable charges.
- Groq's separate built-in Browser Search and Code Interpreter tools are not enabled by default in this project. Their current pricing/allowances must be confirmed in the Groq account before enabling them; do not assume these tools are free.

## Universal capability execution profiles

The generation endpoint now selects task-specific execution checklists from the user's request and appends the matching guidance to the model input. The profiles cover scientific research and paper preparation, preliminary patent/prior-art work, mathematics, data and finance, business planning, security engineering, hardware/chip design, embedded systems and robotics, visual design, voice/language/media, web research, AI model engineering, agents, memory/RAG, and software engineering. Hindi and English terms are supported for the covered profile patterns.

These profiles are **task framing and quality gates only**. They do not add missing tools, credentials, providers, runtimes or hardware. In particular:

- The existing `/v1/research` endpoint remains a bounded scholarly/knowledge-index workflow; it is not general-purpose web browsing, exhaustive news search, government-document crawling, price tracking or patent-database coverage.
- The backend does not currently provide a Python execution sandbox. Mathematical and data-analysis answers must not claim Python execution unless a separately verified execution tool is actually connected.
- Voice input/output depends on the existing Android speech services; this profile does not add a new streaming voice backend.
- Video analysis is limited to media actually uploaded and supported by an implemented decoder/model path; no general video ingestion pipeline is implied.
- Image generation/editing, editable vector design, 3D CAD/EDA, FPGA synthesis, chip fabrication, circuit simulation and physical robotics require their respective tools and target hardware; profile selection alone does not perform them.
- Patent searches are preliminary research, not legal advice or a patentability opinion. Scientific synthesis is not independent proof or peer review. Financial analysis is not a return guarantee.

The selector is exercised by backend unit tests and is wired into `POST /v1/generate`. The request still passes through the existing input-byte budget, authentication, rate limit and provider availability checks. If a required provider or artifact is unavailable, the response must state that limitation rather than fabricate an execution result.

## IBM Quantum hardware connector

- Server routes: `GET /v1/quantum/backends`, `POST /v1/quantum/demo`, and `GET /v1/quantum/jobs/{id}`.
- Configure `IBM_QUANTUM_API_KEY` and `IBM_QUANTUM_SERVICE_CRN` as Render secrets/environment values. Optional `IBM_QUANTUM_BASE_URL` supports `https://quantum.cloud.ibm.com` or `https://eu-de.quantum.cloud.ibm.com`.
- The backend exchanges the API key for a short-lived IAM bearer token and keeps the token only in server memory. The Android app never receives the IBM API key.
- The demo submits a fixed one-qubit sampler circuit to the selected backend only after the user confirms in the app. IBM instance access, available backends, usage allocation and queue availability are controlled by IBM.
- Until those credentials and a valid instance CRN are configured, this is connector code only—not an active QPU connection. Never paste IBM credentials into chat or source files.

## Limits and deployment notes

- Groq request bounds: input content is limited by `GROQ_MAX_INPUT_BYTES` (default 7,000 bytes; clamped to 3,000–7,000), with the system instructions accounted for separately by the budget helper. This is a UTF-8 byte limit, not a tokenizer-based token count. Requested output defaults to 4,096 tokens and is capped at 4,096. A Groq HTTP 413 is not retried with the same payload: the backend compacts the input once and lowers that retry's output cap to at most 800 tokens. If the provider explicitly reports an incomplete response due to `max_output_tokens`, the backend may make at most two bounded continuation calls, each capped at 1,200 tokens. `GROQ_TPM_LIMIT` (default 8,000) is currently reported as budget metadata/diagnostic context; it is not an enforced tokenizer-based TPM limiter.
- Optional server overrides: `GROQ_TPM_LIMIT` (diagnostic/metadata value, not a hard TPM enforcement control) and `GROQ_MAX_INPUT_BYTES` (clamped to 3,000–7,000 bytes).
- Encoded file limit: 10 MiB in the backend; the Android app currently applies a smaller 7 MiB source-file limit.
- Route-aware sliding-window limits: research 4/IP/minute, IBM Quantum submissions 2/IP/minute, Quantum reads 12/IP/minute, agent 8/IP/minute, auth 8/IP/minute, file analysis 6/IP/minute, and ordinary generation 20/IP/minute by default. Authenticated Supabase accounts receive a second per-account route quota; file analysis is additionally capped at 10/account/minute.\n- Shared/distributed enforcement is enabled only when both `RATE_LIMIT_REDIS_REST_URL` and `RATE_LIMIT_REDIS_REST_TOKEN` are configured. The backend executes an atomic Redis Lua sliding-window script and fails closed with HTTP 503 if the configured shared store is unavailable. Without those settings, the implementation deliberately falls back to bounded process-local memory; this mode resets on restart and is not distributed, so production multi-instance protection remains BLOCKED until a shared store is provisioned and verified.\n- Every HTTP response carries a generated `x-request-id`; rate-limit-store failures log that ID without logging credentials or raw identity keys.
- Upstream research/provider response bodies are limited to 2 MiB before JSON parsing or text processing. Research redirects are followed only when the destination remains HTTPS on the explicit provider host allowlist; Groq and IBM requests use redirect rejection.
- CI installs backend dependencies with `npm ci` from the committed `backend/package-lock.json` and runs `npm audit --audit-level=high`.
- Apply provider-level access controls, stronger abuse protection, monitoring and operational review before public production use.


### IBM Quantum job submission safety

IBM Quantum hardware job submission is disabled by default. The backend may list available backends when IBM credentials are configured, but it will reject actual job submissions unless the operator explicitly sets `IBM_QUANTUM_SUBMISSIONS_ENABLED=true` in the server environment. Enable this only after reviewing the selected IBM Quantum plan, instance allocation, and usage quota. Keep `IBM_QUANTUM_API_KEY` and `IBM_QUANTUM_SERVICE_CRN` server-side; never place them in the Android app or source repository.

## Cloud accounts, database profiles and roles

The optional cloud account service uses **Supabase Auth + PostgreSQL**. Apply `backend/migrations/001_user_profiles.sql` to the Supabase project's SQL editor before enabling the service. The migration creates a profile for each Auth user, enables row-level security, permits authenticated users to read only their own profile, and keeps profile writes/role assignment on the trusted server side.

Configure these backend-only secrets in the hosting provider:
- `SUPABASE_URL`: HTTPS project URL.
- `SUPABASE_ANON_KEY`: public Auth client key, used only by the backend Auth REST calls.
- `SUPABASE_SERVICE_ROLE_KEY`: privileged database key. This is a server secret and must never be included in the APK, source control, logs, or client responses.

Account API:
- `POST /v1/auth/signup` — JSON `{ "email", "password", "displayName" }`; passwords must be 12–128 characters. Returns HTTP 202 when email verification is required by Supabase, otherwise 201 with a session.
- `POST /v1/auth/login` — JSON `{ "email", "password" }`; returns Supabase access/refresh tokens and the caller's profile.
- `POST /v1/auth/refresh` — JSON `{ "refreshToken" }`; rotates the Supabase access and refresh tokens.
- `GET /v1/auth/me` — bearer session; returns the current profile and role.
- `POST /v1/auth/logout` — bearer session; revokes the provider session.
- `POST /v1/auth/password` — bearer session and JSON `{ "password" }`; updates the password.
- `POST /v1/auth/password-reset` — JSON `{ "email" }`; delegates recovery email delivery to Supabase Auth.

Supabase Auth owns password hashing, email verification settings, JWT issuance, session expiry and recovery delivery. QUANTUM AI does not store raw passwords or create its own JWTs. New accounts receive the `user` role. Promote an administrator only through a trusted database-owner operation after verifying the person's identity; never accept a role from signup/profile input. The server validates each Supabase bearer token with Auth and loads the role from the protected profile table. Existing `APP_ACCESS_TOKEN` authentication remains available for backward compatibility during migration.

The database integration is **optional and fails closed** when any Supabase setting is absent. A configured Supabase project, applied migration, valid secrets, email provider settings, SMTP/recovery templates and live end-to-end signup/login/recovery must be verified before calling cloud accounts production-ready. This PR does not provision a paid cloud project or configure DNS/SMTP; those are separate deployment steps. The Android Account screen now exposes signup/login, profile, manual session refresh, password recovery/update, role management and account deletion. The Android Memory screen exposes a separate default-off Cloud Memory opt-in, save, search and per-entry delete controls. Do not paste service-role secrets into ChatGPT or commit them.

Additional account controls:
- `POST` (Android) or `PATCH` `/v1/admin/users/{user-id}/role` — administrator-only JSON `{ "role": "user" | "admin" }`. The caller's role is loaded from the protected profile row; a request body cannot grant its own role.
- Admin bootstrap is deliberately a database-owner operation. After verifying the first administrator out-of-band, run a one-time SQL update in the Supabase SQL editor: `update public.user_profiles set role = 'admin' where email = lower('verified-admin@example.com');`. Replace the address with the verified account. Do not expose service-role credentials or create a public admin signup.

Opt-in cloud memory API (requires a signed-in account JWT; the legacy shared app token is not sufficient):
- `POST /v1/memory` — JSON `{ "key", "value", "namespace", "tags", "consent": true }`. Explicit `consent: true` is mandatory; content is capped at 32 KiB.
- `GET /v1/memory?namespace=default&q=optional%20terms&limit=10` — searches only the authenticated account's records, with deterministic lexical ranking (key > tags > content).
- `DELETE /v1/memory/{entry-uuid}` — deletes only an entry owned by the authenticated account.

Cloud memory is durable PostgreSQL JSONB storage with per-user row-level security, owner indexes and bounded tags/content. Retrieval is lexical, not embeddings/vector search. The app must present a clear opt-in and controls to inspect/delete memory before exposing these endpoints in its UI.

- `POST /v1/auth/delete-account` — bearer session plus JSON `{ "password" }`; requires current-password reauthentication and deletes the Supabase Auth user. The database foreign-key cascades remove the profile and that account's cloud memory. Treat this as an irreversible user-requested operation.

## Website server-to-server access

- Optional `WEBSITE_API_TOKEN` authorizes the QUANTUM AI website proxy for `POST /v1/generate` only.
- The value must be exactly 64 lowercase hexadecimal characters, generated with `openssl rand -hex 32`.
- Configure the same value as `WEBSITE_API_TOKEN` on this backend and `BACKEND_APP_ACCESS_TOKEN` on the website web service.
- This token does not authorize research, memory, quantum, agent, account, or admin routes. It does not replace or rotate `APP_ACCESS_TOKEN`, and the Android app continues using its existing authentication.
- Keep the token in the hosting provider's private environment settings. Never commit it or expose it to browser JavaScript.
