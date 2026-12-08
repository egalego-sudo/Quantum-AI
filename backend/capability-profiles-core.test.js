import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCapabilityInstructions,
  resolveLocalCapabilityProfiles,
  selectCapabilityProfiles
} from "./capability-profiles-core.js";

const unrelated = [
  ["Is vitamin c good for skin?", "c_cpp"],
  ["Explain how a lymph node works", "javascript_typescript"],
  ["Give me a study plan for exams", "evidence_based_study"],
  ["Fix this bug step by step", "progressive_learning"],
  ["Learn from my mistakes in code review", "progressive_learning"],
  ["Improve accessibility of my Python desktop GUI", "html_css"],
  ["इस संदर्भ में क्या बदलें?", "evidence_based_study"]
];

test("does not match ambiguous English or Hindi wording", () => {
  for (const [prompt, forbidden] of unrelated) {
    assert.equal(selectCapabilityProfiles(prompt).includes(forbidden), false, prompt);
  }
});

test("C is case-sensitive and requires an explicit programming clue", () => {
  assert.equal(selectCapabilityProfiles("Is vitamin c good for skin?").includes("c_cpp"), false);
  assert.ok(selectCapabilityProfiles("Write a C program to sort numbers").includes("c_cpp"));
  assert.ok(selectCapabilityProfiles("Explain C11 memory ordering").includes("c_cpp"));
  assert.ok(selectCapabilityProfiles("Write a C++ program").includes("c_cpp"));
});

test("ambiguous standalone technology words do not trigger profiles", () => {
  for (const word of ["react", "node", "rust", "swift"]) {
    assert.equal(selectCapabilityProfiles(word).length, 0, word);
  }
});

test("specific technology contexts still select the intended language", () => {
  assert.ok(selectCapabilityProfiles("Fix this Node.js server").includes("javascript_typescript"));
  assert.ok(selectCapabilityProfiles("Build a React component").includes("javascript_typescript"));
  assert.ok(selectCapabilityProfiles("Review this Rust program").includes("rust"));
  assert.ok(selectCapabilityProfiles("Write a SwiftUI view").includes("swift"));
});

test("learning path requires a specific learning-path request", () => {
  for (const prompt of ["step by step", "Fix this bug step by step", "Learn from my mistakes in code review"]) {
    assert.equal(selectCapabilityProfiles(prompt).includes("progressive_learning"), false, prompt);
  }
  assert.ok(selectCapabilityProfiles("Create a beginner to expert curriculum").includes("progressive_learning"));
  assert.ok(selectCapabilityProfiles("Teach me Python from scratch").includes("progressive_learning"));
});

test("evidence mode avoids generic study, sources and context wording", () => {
  for (const prompt of ["study plan for exams", "sources", "इस संदर्भ में क्या बदलें?", "Explain this context"]) {
    assert.equal(selectCapabilityProfiles(prompt).includes("evidence_based_study"), false, prompt);
  }
  assert.ok(selectCapabilityProfiles("Write an evidence-based literature review").includes("evidence_based_study"));
  assert.ok(selectCapabilityProfiles("इस विषय का प्रमाण-आधारित अध्ययन और स्रोतों सहित शोध कीजिए").includes("evidence_based_study"));
});

test("caps language profiles at three and app profiles at two", () => {
  const resolved = resolveLocalCapabilityProfiles("Python Java Kotlin PHP SQL Bash Android app website web app backend API database");
  assert.ok(resolved.languageProfiles.length <= 3);
  assert.ok(resolved.appProfiles.length <= 2);
});

test("selection and instruction building use the same resolver", () => {
  const prompt = "Build an Android app in Kotlin from scratch with an evidence-based research report";
  const resolved = resolveLocalCapabilityProfiles(prompt);
  const selected = selectCapabilityProfiles(prompt);
  for (const id of resolved.selectedProfiles) assert.ok(selected.includes(id));
  const guide = buildCapabilityInstructions(prompt);
  assert.match(guide, /ANDROID APP WORKFLOW/);
  assert.match(guide, /PROGRESSIVE LEARNING PATH/);
  assert.match(guide, /EVIDENCE-BASED STUDY/);
});

test("returned arrays are fresh and caller mutation cannot leak", () => {
  const first = selectCapabilityProfiles("Write a Python program");
  first.push("poisoned_profile");
  const second = selectCapabilityProfiles("Write a Python program");
  assert.equal(second.includes("poisoned_profile"), false);

  const resolved = resolveLocalCapabilityProfiles("Write a Python program");
  resolved.languageProfiles.push("poisoned_profile");
  assert.equal(resolveLocalCapabilityProfiles("Write a Python program").languageProfiles.includes("poisoned_profile"), false);
});

test("empty input returns fresh empty results and no guidance", () => {
  const first = selectCapabilityProfiles("");
  first.push("poisoned_profile");
  assert.deepEqual(selectCapabilityProfiles(""), []);
  assert.equal(buildCapabilityInstructions("  "), "");
  assert.deepEqual(resolveLocalCapabilityProfiles("").selectedProfiles, []);
});
