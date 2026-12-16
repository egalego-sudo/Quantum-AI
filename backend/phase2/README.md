# QUANTUM AI Phase 2 — Cloud Memory and Pins

This phase adds opt-in cloud memory persistence and per-user memory pin operations.
It is isolated under `backend/phase2` and does not replace Phase 1 modules.

## Layout

- `src/existing/supabase-memory.js` — consent-gated memory persistence and search.
- `src/memory-pins.js` — user-scoped pin, unpin, list, and get operations.
- `migrations/003_memory_pins.sql` — additive pin columns and index.
- `migrations/004_memory_pin_limit.sql` — database-enforced per-user cap of 20, including concurrent requests.
- `test/` — Phase 2 tests.

## Test

Run `npm test` from this directory. Unit tests use isolated fake PostgREST transports and never connect to a real Supabase project.
The dedicated CI integration job provisions a disposable PostgreSQL 16 service, verifies the database name and test environment, then applies migrations 003/004 only to that ephemeral test database. Never apply these migrations from tests to production.
