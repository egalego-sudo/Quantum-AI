import test from "node:test";
import assert from "node:assert/strict";
import { buildCapabilityInstructions, selectCapabilityProfiles } from "./capability-specialization.js";

test("enables evidence-based study for explicit English research requests", () => {
  const prompt = "Create an evidence-based literature review with peer-reviewed sources and citations";
  const profiles = selectCapabilityProfiles(prompt);
  const guide = buildCapabilityInstructions(prompt);
  assert.ok(profiles.includes("evidence_based_study"));
  assert.match(guide, /prioritize relevant primary evidence/i);
  assert.match(guide, /systematic reviews\/meta-analyses/i);
  assert.match(guide, /corroborate material claims with independent sources/i);
  assert.match(guide, /never invent citations/i);
  assert.match(guide, /UNVERIFIED/);
});

test("enables evidence-based study for explicit Hindi research requests", () => {
  const prompt = "इस विषय का प्रमाण-आधारित अध्ययन और स्रोतों सहित शोध कीजिए";
  const profiles = selectCapabilityProfiles(prompt);
  const guide = buildCapabilityInstructions(prompt);
  assert.ok(profiles.includes("evidence_based_study"));
  assert.match(guide, /publication date, methods, sample size/i);
  assert.match(guide, /established consensus, contested findings/i);
});

test("evidence mode is not added to unrelated ordinary prompts", () => {
  assert.equal(selectCapabilityProfiles("Write a simple hello world program").includes("evidence_based_study"), false);
  assert.equal(buildCapabilityInstructions("Write a simple hello world program").includes("EVIDENCE-BASED STUDY"), false);
});

test("integrates the actual universal capability profiles", () => {
  const prompt = "Prepare a research paper, advanced mathematics proof and preliminary patent search";
  const profiles = selectCapabilityProfiles(prompt);
  const guide = buildCapabilityInstructions(prompt);
  assert.ok(profiles.includes("scientific_research"));
  assert.ok(profiles.includes("mathematics_and_proof"));
  assert.ok(profiles.includes("patent_and_feasibility"));
  assert.match(guide, /SCIENTIFIC RESEARCH/i);
  assert.match(guide, /MATHEMATICS/i);
  assert.match(guide, /PATENT \/ FEASIBILITY/i);
});


test("full integration keeps ambiguous ordinary English and Hindi prompts unclassified", () => {
  const cases = [
    ["Is vitamin c good for skin?", "c_cpp"],
    ["Explain how a lymph node works", "javascript_typescript"],
    ["Give me a study plan for exams", "evidence_based_study"],
    ["Fix this bug step by step", "progressive_learning"],
    ["Learn from my mistakes in code review", "progressive_learning"],
    ["Improve accessibility of my Python desktop GUI", "html_css"],
    ["इस संदर्भ में क्या बदलें?", "evidence_based_study"]
  ];
  for (const [prompt, forbidden] of cases) {
    assert.equal(selectCapabilityProfiles(prompt).includes(forbidden), false, prompt);
  }
});

test("standalone ambiguous technology words do not select language profiles", () => {
  for (const word of ["react", "node", "rust", "swift"]) {
    const profiles = selectCapabilityProfiles(word);
    assert.equal(profiles.includes("javascript_typescript"), false, word);
    assert.equal(profiles.includes("rust"), false, word);
    assert.equal(profiles.includes("swift"), false, word);
  }
});
