# QUANTUM AI Phase 2 — Cloud Memory and Pins

This phase adds opt-in cloud memory persistence and per-user memory pin operations.
It is isolated under `backend/phase2` and does not replace Phase 1 modules.

## Layout

- `src/existing/supabase-memory.js` — consent-gated memory persistence and search.
- `src/memory-pins.js` — user-scoped pin, unpin, list, and get operations.
- `migrations/003_memory_pins.sql` — additive pin columns and index.
- `test/` — Phase 2 tests.

## Test

Run `npm test` from this directory. Tests must use an isolated fake/test PostgREST implementation.
Do not apply migrations or run destructive checks against production.
