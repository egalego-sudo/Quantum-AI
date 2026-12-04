import test from "node:test";
import assert from "node:assert/strict";
import { buildCapabilityInstructions, selectCapabilityProfiles } from "./capability-specialization.js";

test("enables evidence-based study for English research requests", () => {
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

test("enables evidence-based study for Hindi research and study requests", () => {
  const prompt = "इस विषय का प्रमाण-आधारित अध्ययन और स्रोतों सहित शोध कीजिए";
  const profiles = selectCapabilityProfiles(prompt);
  const guide = buildCapabilityInstructions(prompt);
  assert.ok(profiles.includes("evidence_based_study"));
  assert.match(guide, /publication date, methods, sample size/i);
  assert.match(guide, /established consensus, contested findings/i);
});

test("evidence-based study is not added to unrelated ordinary prompts", () => {
  assert.equal(selectCapabilityProfiles("Write a simple hello world program").includes("evidence_based_study"), false);
  assert.equal(buildCapabilityInstructions("Write a simple hello world program").includes("EVIDENCE-BASED STUDY"), false);
});
