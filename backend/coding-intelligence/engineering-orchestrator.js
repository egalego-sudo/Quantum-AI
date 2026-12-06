import { AgentController, AutonomousExecutionLoop } from "../agents/agent-engine.js";
import { buildArchitectureMap, indexRepository, inspectRepositoryRisks, repositoryHealth, searchRepository } from "./repository-engine.js";

const ROLE_DESCRIPTIONS = Object.freeze({
  "repository-intelligence": "Builds a bounded source and dependency index; reports concrete files and symbols.",
  "principal-architect": "Summarizes components, languages, and observed local dependency edges.",
  "security-reviewer": "Surfaces static review markers with path/line evidence, never returns matched secret text.",
  "test-planner": "Finds existing test files and reports relevant indexed files for a query; it does not claim tests were run.",
  "release-verifier": "Reports index limits and evidence status; does not assert build or release success."
});

/**
 * Reuses the existing QUANTUM AI agent DAG controller. Registered agents only
 * inspect source and return evidence; they cannot modify files, run commands,
 * contact providers, or approve releases.
 */
export async function runRepositoryEngineeringReview({ root, query = "", signal, onEvent } = {}) {
  const index = await indexRepository(root);
  const architecture = buildArchitectureMap(index);
  const findings = inspectRepositoryRisks(index);
  const controller = new AgentController({ executor: new AutonomousExecutionLoop({ maxSteps: 12, maxTaskTimeoutMs: 10_000 }) });
  const evidence = { index, architecture, findings, query: String(query).slice(0, 500) };
  const handlers = {
    "repository-intelligence": async () => ({ files: index.files.map(file => ({ path: file.path, symbols: file.symbols })), dependencyEdges: index.edges }),
    "principal-architect": async () => architecture,
    "security-reviewer": async () => findings,
    "test-planner": async () => ({ query: evidence.query, relevantFiles: searchRepository(index, evidence.query, { limit: 30 }), existingTestFiles: index.files.filter(file => /(?:^|[/.])(?:test|tests|spec|specs)(?:[/.]|$)|(?:\.test\.|\.spec\.)/i.test(file.path)).map(file => file.path), executionStatus: "not-run" }),
    "release-verifier": async () => repositoryHealth(index, findings)
  };
  for (const [id, handler] of Object.entries(handlers)) controller.registerAgent(id, handler, { description: ROLE_DESCRIPTIONS[id] });
  const tasks = [
    { id: "index", agent: "repository-intelligence", description: "Inspect bounded supported source files and local import edges." },
    { id: "architecture", agent: "principal-architect", description: "Summarize observed repository architecture.", dependsOn: ["index"] },
    { id: "security", agent: "security-reviewer", description: "Report static review markers with source locations.", dependsOn: ["index"], parallelSafe: true },
    { id: "tests", agent: "test-planner", description: "Locate relevant source and existing tests without executing them.", dependsOn: ["index"], parallelSafe: true },
    { id: "verification", agent: "release-verifier", description: "Report bounded index health and evidence limits.", dependsOn: ["architecture", "security", "tests"] }
  ];
  return controller.run(tasks, { signal, onEvent, maxRetriesPerTask: 0 });
}

export { ROLE_DESCRIPTIONS };
