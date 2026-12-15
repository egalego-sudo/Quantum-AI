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
  for (const id of ["ai_architecture_and_training","ai_data_pipeline","rag_memory","multimodal_voice","ai_agents_tools"]) {
    assert.ok(profiles.includes(id), "missing profile: " + id);
  }
});

test("recognizes scientific research, mathematical modeling and Hindi requests", () => {
  const prompt = "वैज्ञानिक प्रश्न, शोधपत्र, परिकल्पना, प्रयोग, सिमुलेशन, गणितीय मॉडल और वैज्ञानिक रिपोर्ट तैयार करो";
  const profiles = selectUniversalCapabilityProfiles(prompt);
  assert.ok(profiles.includes("scientific_research"));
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


test("recognizes research, patent, mathematics, finance and business capability areas", () => {
  const prompt = "Prepare a research paper, preliminary patent prior-art search, calculus and differential equations, CSV data analysis, balance sheet cash flow, startup business plan and revenue model";
  const profiles = selectUniversalCapabilityProfiles(prompt);
  for (const id of ["scientific_research", "patent_and_feasibility", "mathematics_and_proof", "data_science_and_finance", "business_and_startup"]) {
    assert.ok(profiles.includes(id), "missing profile: " + id);
  }
});

test("recognizes security, chip design, embedded robotics and visual design", () => {
  const prompt = "Perform API vulnerability assessment, design a RISC-V CPU with SystemVerilog FPGA, integrate embedded sensors for robot movement, and create a logo infographic and UI UX";
  const profiles = selectUniversalCapabilityProfiles(prompt);
  for (const id of ["security_engineering", "hardware_and_chip_design", "embedded_and_robotics", "creative_design_and_visuals"]) {
    assert.ok(profiles.includes(id), "missing profile: " + id);
  }
});

test("recognizes voice, video, latest web research and Hindi capability requests", () => {
  const prompt = "नवीनतम जानकारी, सरकारी दस्तावेज, स्रोतों की तुलना, स्पीच टू टेक्स्ट, टेक्स्ट टू स्पीच, वीडियो विश्लेषण, उच्चारण और हिंदी ट्यूटोरियल";
  const profiles = selectUniversalCapabilityProfiles(prompt);
  for (const id of ["web_and_deep_research", "voice_language_and_media", "learning_and_explanation"]) {
    assert.ok(profiles.includes(id), "missing profile: " + id);
  }
});

test("guidance states unavailable web, scientific and hardware validation limits", () => {
  const guide = buildUniversalCapabilityInstructions("Deep research, scientific discovery and CPU hardware simulation");
  assert.match(guide, /not proof of a scientific discovery/i);
  assert.match(guide, /If no web provider is connected/i);
  assert.match(guide, /silicon validation/i);
  assert.match(guide, /DESIGNED, IMPLEMENTED, COMMITTED, BUILT, TESTED, DEPLOYED or INDEPENDENTLY VERIFIED/i);
});


test("covers general mathematics, Python calculations and Hindi speech/video wording", () => {
  const prompt = "सामान्य गणित और Python data analysis, आवाज के माध्यम से बातचीत, बोलकर सवाल, कहानी और संवाद, वीडियो की सामग्री का विश्लेषण";
  const profiles = selectUniversalCapabilityProfiles(prompt);
  assert.ok(profiles.includes("mathematics_and_proof"));
  assert.ok(profiles.includes("data_science_and_finance"));
  assert.ok(profiles.includes("voice_language_and_media"));
});
