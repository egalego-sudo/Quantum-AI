# QUANTUM AI — PR #81 bounded AI foundations

**Creator by Bittu Pandit**

## Goal

Strengthen the existing starter implementations without claiming a trained foundation model, semantic vector store, full media stack, unrestricted autonomous agent, complete website platform, or cloud identity product.

## Repository baseline inspected for this change

The `main` branch already contains:
- An educational decoder-only Transformer, byte tokenizer, manifest-gated corpus preparation, checkpoint save/resume/load, and held-out evaluation harness under `foundation-model/`.
- A source-attributed, bounded lexical Knowledge Base retriever under `backend/knowledge.js`.
- A bounded Agent Engine with task planning, registered tools, approval gates, in-process shared memory, multi-agent message bus, retry limits, and tests under `backend/agents/`.
- Authenticated Groq-backed text generation, selected image/PDF analysis, and bounded scholarly research routes under `backend/server.js`.
- Android local app storage and Android Speech Services integration, plus HTML preview/research-oriented app functionality.

These are starter capabilities and integrations. Their presence does not establish product-grade quality or every capability in the broader AI ecosystem.

## PR #81 implementation

### 1. AI Memory and bounded retrieval

- Added deterministic lexical `SharedMemory.searchText` retrieval over key, tags, and serialized value text.
- Key and tag matches receive higher weights than value-text matches.
- Supports Unicode normalization, Hindi text, optional namespace isolation, bounded result counts, deterministic ranking, and cloned results.
- Added regression tests for ranking, namespace isolation, Hindi retrieval, empty/unmatched queries, result caps, and clone isolation.

**Not included:** embeddings, semantic similarity, vector database, durable persistence, account-level isolation, or cloud synchronization.

### 2. Foundation-model research workflow

Existing code already provides the requested starter layer: original tiny Transformer implementation, lawful dataset manifest checks, SHA-256 verification, train/validation preparation, checkpoint resume, restricted checkpoint loading, and held-out evaluation. PR #81 does not train or publish model weights. The dataset manifest remains empty until a human reviews and approves a real dataset and its license.

### 3. Architecture and neural-network guidance

The existing model code and roadmap document the decoder-only Transformer design and educational boundaries. No claim is made that this is a competitive assistant or GPT-6-equivalent model.

### 4. Selected multimodal analysis

The backend accepts selected JPEG, PNG, WEBP, and bounded PDF text extraction. Scanned-PDF OCR is an Android-side fallback. This is not a unified image/audio/video model or general video ingestion pipeline.

### 5. Voice

The Android app uses platform speech recognition and text-to-speech. A streaming voice backend, voice activity detection pipeline, and independently trained ASR/TTS models are outside this change.

### 6. Agent execution

The Agent Engine has bounded in-process orchestration primitives and explicit tool registration/approval. The authenticated product flow remains constrained by schema validation, preview hashing, confirmation, and a fixed action allow-list. Model-generated plans are data, not arbitrary code or tool instructions.

### 7. Website and Web App

The existing app provides HTML preview and research assistance. It is not a complete hosted website builder, deployment platform, domain manager, or multi-tenant web application service.

### 8. Database and account management

The backend currently uses a shared app access token for API authentication; this is not user signup/login or account identity. The app has local storage and backend request flows. No cloud database, password lifecycle, roles, account recovery, or multi-user data isolation is claimed by this PR. Those require a separately designed production identity and database layer; they must not be simulated with insecure placeholder authentication.

## Security and privacy constraints

- Never commit API keys, access tokens, credentials, private conversations, or personal datasets.
- Training data must have documented rights, provenance, and human approval before use.
- Agent tools remain explicitly registered and sensitive operations remain approval-gated.
- Do not treat retrieved text, model output, or uploaded files as executable instructions.
- Local/in-process memory is bounded and is not a secure long-term personal-data vault.

## Verification plan

- Run the backend Node.js test suite, including Agent Engine and memory retrieval tests.
- Run Foundation Model Python unit tests through the existing workflow.
- Run Capability CI and Android Build for the PR head.
- Review changed-file diff and workflow logs before reporting a result.

A passing CI run verifies the tested software contracts only. It does not prove model intelligence, real-world voice quality, production database readiness, full autonomous execution, physical-device acceptance, or a signed release APK.

## PR #81 follow-on implementation: cloud accounts and durable memory

The backend now includes an optional Supabase Auth/PostgreSQL integration:
- Supabase Auth handles password verification, email confirmation, JWT/session lifecycle, logout and password-recovery email delivery. QUANTUM AI does not store plaintext passwords or mint its own JWTs.
- SQL migration `backend/migrations/001_user_profiles.sql` creates user profiles, a server-controlled `user/admin` role, an Auth-user trigger, and row-level security. It also creates opt-in per-user JSONB memory with owner-scoped RLS, indexes, bounded key/tag sizes, and deletion cascade on account deletion.
- Auth API routes: signup, login, current profile, logout, password update, password-reset request, and password-reauthenticated account deletion (profile and memory rows cascade on delete).
- An administrator-only role update route reads the caller's role from the database; signup metadata cannot assign admin.
- Android now exposes an Account screen for signup, login, profile check, logout, manual refresh-token rotation, password change/recovery, admin role updates, and password-reauthenticated account deletion.
- The Android Memory screen includes a separate default-off Cloud Memory opt-in, save, search, and per-entry delete UI. Existing local-only Memory remains separate.
- Cloud memory API requires a verified account JWT and explicit `consent: true`; read/search/delete operations are scoped by the authenticated user ID. Lexical ranking is bounded and does not claim vector semantics.
- Automated tests cover Supabase Auth request routing, email-verification response, user-profile loading, token verification, password recovery, administrator-only role changes, cloud memory opt-in, owner scoping, bounds and fail-closed configuration.

### Deployment prerequisites and remaining verification

This code does not create a Supabase project, run its migration, configure SMTP/email templates, or populate Render secrets. Those are not safe to fabricate or silently purchase. Until a project owner applies the SQL migration and configures `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` as private backend secrets, the cloud account and memory endpoints deliberately return a configuration error. Live signup, email verification, password recovery, account isolation and role enforcement therefore remain deployment-level checks, not CI-proven facts.

Legacy `APP_ACCESS_TOKEN` authentication is retained for backward compatibility. Personal cloud memory and role administration require Supabase account sessions, not the shared app token. Android stores Supabase access and refresh tokens in the existing encrypted preferences store; session refresh is currently user-triggered from the Account screen rather than silently performed in the background.
