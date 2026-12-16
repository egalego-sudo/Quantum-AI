# QUANTUM AI Phase 1 (independent JavaScript modules)

This is a new JavaScript implementation based on the Phase 1 capability requirements, not a recovered copy of previously pasted source. It is intentionally isolated from backend/agents/agent-engine.js.

## Layout
- src/math-engine.js — exact rational arithmetic, expression parsing/evaluation, symbolic differentiation.
- src/logic.js — propositional logic parsing, evaluation, truth tables, equivalence and entailment.
- src/units.js — dimension-safe unit conversion, including affine temperature scales.
- src/phase1-agents.js — request classification, bounded planning, handler execution, independent verification and run history.
- src/agent-engine-adapter.js — registers math, logic and unit capabilities with QUANTUM AI’s existing AgentController.
- test/*.test.js — Node built-in test suite.

## Run
From backend/: npm test
Or from this directory: node --test test/

Requires Node.js 20+ and uses only built-in APIs. No third-party dependency is introduced.

## Integration
The adapter registers three allow-listed Phase 1 agents with the existing `backend/agents/agent-engine.js` `AgentController`. The authenticated `POST /v1/phase1/execute` route accepts one explicit capability and operation. It is disabled unless both `QUANTUM_AI_PHASE1_ENABLED=true` and `QUANTUM_AI_ENV=test|sandbox` are set. Production mode cannot enable this test/sandbox route by setting the feature flag alone. Existing Agent Engine implementation and tests remain unchanged.

## Safety
These tests are deterministic unit and integration tests. The HTTP tests start a local child-process backend with a dummy test token, no provider credentials, and the explicit test-environment gate. They do not call production services, use production credentials, modify recordings, or write to external systems.
