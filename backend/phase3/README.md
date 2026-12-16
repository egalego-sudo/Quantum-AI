# QUANTUM AI Phase 3 — Provider Routing, Memory Services and Verification

This phase is an isolated backend module set. It does not change the existing Agent Engine or production routes.

## Modules
- \`src/provider-router.js\`: validated requests, explicit provider configuration, bounded retries and fallback.
- \`src/benchmark.js\`: deterministic benchmark cases, strict graders and hash-only response records.
- \`src/memory-search.js\`: user-scoped, bounded PostgREST pagination and ranking.
- \`src/memory-service.js\`: authentication boundary that derives user identity from the verified token and discards caller-supplied identity fields.
- \`src/sql-lint.js\`: conservative static SQL checks; this is not a PostgreSQL parser or migration proof.

## Test
From this directory run \`node --test test/\`. The repository-wide \`npm test\` also discovers these tests.

All tests use fake provider/PostgREST transports and temporary directories. They do not call model providers, connect to Supabase, or apply migrations. No production credentials are required.

## Safety limits
- Ollama is included only when explicitly configured and is restricted to loopback hosts.
- Groq/OpenRouter are skipped unless their corresponding keys are explicitly supplied.
- Provider requests have bounded message counts, payload size, token limits, retries and timeouts.
- Benchmark results persist response hashes, not raw model responses.
- Memory queries always include the authenticated user ID; client-provided \`user_id\` and \`userId\` are ignored.
- SQL lint is only a static guard. Migrations must still be reviewed and tested against an isolated disposable PostgreSQL database before application. Never run these migrations against production as part of unit tests.
