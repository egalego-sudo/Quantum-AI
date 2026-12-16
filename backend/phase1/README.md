# QUANTUM AI Phase 1 (independent JavaScript modules)

This is a new JavaScript implementation based on the Phase 1 capability requirements, not a recovered copy of previously pasted source. It is intentionally isolated from backend/agents/agent-engine.js.

## Layout
- src/math-engine.js — exact rational arithmetic, expression parsing/evaluation, symbolic differentiation.
- src/logic.js — propositional logic parsing, evaluation, truth tables, equivalence and entailment.
- src/units.js — dimension-safe unit conversion, including affine temperature scales.
- src/phase1-agents.js — request classification, bounded planning, handler execution, independent verification and run history.
- test/*.test.js — Node built-in test suite.

## Run
From backend/: npm test
Or from this directory: node --test test/

Requires Node.js 20+ and uses only built-in APIs. No third-party dependency is introduced.

## Integration boundary
No imports from backend/agents/agent-engine.js. The existing Agent Engine and its tests are not modified. Host integration should be done later through an explicit adapter after this module suite passes.

## Safety
These tests are local deterministic unit tests. They do not call production services, use credentials, modify recordings, or write to external systems.
