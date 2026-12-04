import test from "node:test";
import assert from "node:assert/strict";
import { buildUniversalCapabilityInstructions, selectUniversalCapabilityProfiles } from "./universal-capability-profiles.js";

test("recognizes software engineering disciplines and delivery operations", () => {
  const prompt = "Build a browser extension, game, operating system component, search engine, API, database and login system; add payment integration, tests, debugging, optimization, code review and production deployment";
  const profiles = selectUniversalCapabilityProfiles(prompt);
  for (const id of ["browser_extensions","game_development","operating_system","search_engine","api_design","database_operations","authentication","payments","software_quality","cloud_deployment"]) {
    assert.ok(profiles.includes(id), "missing profile: " + id);
  }
});

test("recognizes AI model, data, retrieval, multimodal and agent workflows", () => {
  const prompt = "Design AI architecture, neural network transformer tokenizer, dataset cleaning, pretraining, fine-tuning, instruction tuning, reinforcement learning, model evaluation, benchmark, quantization, inference optimization, offline AI, RAG memory, multimodal image understanding, voice AI and tool-calling agents";
  const profiles = selectUniversalCapabilityProfiles(prompt);
  for (const id of ["ai_architecture","ai_data_pipeline","rag_memory","multimodal_voice","ai_agents_tools"]) {
    assert.ok(profiles.includes(id), "missing profile: " + id);
  }
});

test("recognizes scientific research, mathematical modeling and Hindi requests", () => {
  const prompt = "वैज्ञानिक प्रश्न, शोधपत्र, परिकल्पना, प्रयोग, सिमुलेशन, गणितीय मॉडल और वैज्ञानिक रिपोर्ट तैयार करो";
  const profiles = selectUniversalCapabilityProfiles(prompt);
  assert.ok(profiles.includes("scientific_method"));
  assert.ok(profiles.includes("mathematical_modeling"));
});

test("payment and agent guidance includes explicit safety gates", () => {
  const guide = buildUniversalCapabilityInstructions("Implement payment webhooks and autonomous AI agents");
  assert.match(guide, /never initiate a real charge without explicit authorization/i);
  assert.match(guide, /explicit confirmation bound to the exact action/i);
  assert.match(guide, /deny-by-default authorization/i);
});

test("production and data workflows distinguish implementation from verification", () => {
  const guide = buildUniversalCapabilityInstructions("Deploy a cloud application with database migrations");
  assert.match(guide, /rollback/i);
  assert.match(guide, /backward-compatible and reversible/i);
  assert.match(guide, /independently verified/i);
});

test("empty or unrelated prompts do not add universal profiles", () => {
  assert.deepEqual(selectUniversalCapabilityProfiles(" "), []);
  assert.equal(buildUniversalCapabilityInstructions("hello"), "");
});
