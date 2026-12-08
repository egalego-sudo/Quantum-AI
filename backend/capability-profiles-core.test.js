import test from "node:test";
import assert from "node:assert/strict";
import {
  buildLocalCapabilityGuides,
  resolveLocalCapabilityProfiles,
  selectLocalCapabilityProfiles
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
    assert.equal(selectLocalCapabilityProfiles(prompt).includes(forbidden), false, prompt);
  }
});

test("C is case-sensitive and requires an explicit programming clue", () => {
  assert.equal(selectLocalCapabilityProfiles("Is vitamin c good for skin?").includes("c_cpp"), false);
  assert.ok(selectLocalCapabilityProfiles("Write a C program to sort numbers").includes("c_cpp"));
  assert.ok(selectLocalCapabilityProfiles("Explain C11 memory ordering").includes("c_cpp"));
  assert.ok(selectLocalCapabilityProfiles("Write a C++ program").includes("c_cpp"));
});

test("ambiguous standalone technology words do not trigger profiles", () => {
  for (const word of ["react", "node", "rust", "swift"]) {
    assert.equal(selectLocalCapabilityProfiles(word).length, 0, word);
  }
});

test("specific technology contexts still select the intended language", () => {
  assert.ok(selectLocalCapabilityProfiles("Fix this Node.js server").includes("javascript_typescript"));
  assert.ok(selectLocalCapabilityProfiles("Build a React component").includes("javascript_typescript"));
  assert.ok(selectLocalCapabilityProfiles("Review this Rust program").includes("rust"));
  assert.ok(selectLocalCapabilityProfiles("Write a SwiftUI view").includes("swift"));
});

test("learning path requires a specific learning-path request", () => {
  for (const prompt of ["step by step", "Fix this bug step by step", "Learn from my mistakes in code review"]) {
    assert.equal(selectLocalCapabilityProfiles(prompt).includes("progressive_learning"), false, prompt);
  }
  assert.ok(selectLocalCapabilityProfiles("Create a beginner to expert curriculum").includes("progressive_learning"));
  assert.ok(selectLocalCapabilityProfiles("Teach me Python from scratch").includes("progressive_learning"));
});

test("evidence mode avoids generic study, sources and context wording", () => {
  for (const prompt of ["study plan for exams", "sources", "इस संदर्भ में क्या बदलें?", "Explain this context"]) {
    assert.equal(selectLocalCapabilityProfiles(prompt).includes("evidence_based_study"), false, prompt);
  }
  assert.ok(selectLocalCapabilityProfiles("Write an evidence-based literature review").includes("evidence_based_study"));
  assert.ok(selectLocalCapabilityProfiles("इस विषय का प्रमाण-आधारित अध्ययन और स्रोतों सहित शोध कीजिए").includes("evidence_based_study"));
});

test("caps language profiles at three and app profiles at two", () => {
  const resolved = resolveLocalCapabilityProfiles("Python Java Kotlin PHP SQL Bash Android app website web app backend API database");
  assert.ok(resolved.languageProfiles.length <= 3);
  assert.ok(resolved.appProfiles.length <= 2);
});

test("selection and instruction building use the same resolver", () => {
  const prompt = "Build an Android app in Kotlin from scratch with an evidence-based research report";
  const resolved = resolveLocalCapabilityProfiles(prompt);
  const selected = selectLocalCapabilityProfiles(prompt);
  assert.deepEqual(resolved.profiles.map(profile => profile.id), resolved.selectedProfiles);
  assert.ok(resolved.profiles.every(profile => typeof profile.guide === "string" && profile.guide.length > 0));
  for (const id of resolved.selectedProfiles) assert.ok(selected.includes(id));
  const guide = buildLocalCapabilityGuides(prompt, resolved).join("\n");
  assert.match(guide, /ANDROID APP WORKFLOW/);
  assert.match(guide, /PROGRESSIVE LEARNING PATH/);
  assert.match(guide, /EVIDENCE-BASED STUDY/);
});

test("returned arrays are fresh and caller mutation cannot leak", () => {
  const first = selectLocalCapabilityProfiles("Write a Python program");
  first.push("poisoned_profile");
  const second = selectLocalCapabilityProfiles("Write a Python program");
  assert.equal(second.includes("poisoned_profile"), false);

  const resolved = resolveLocalCapabilityProfiles("Write a Python program");
  resolved.languageProfiles.push("poisoned_profile");
  resolved.profiles[0].guide = "poisoned guide";
  resolved.profiles.push({ id: "poisoned_profile", guide: "poisoned" });
  const freshResolved = resolveLocalCapabilityProfiles("Write a Python program");
  assert.equal(freshResolved.languageProfiles.includes("poisoned_profile"), false);
  assert.equal(freshResolved.profiles.some(profile => profile.id === "poisoned_profile"), false);
  assert.notEqual(freshResolved.profiles[0].guide, "poisoned guide");
});

test("empty input returns fresh empty results and no guidance", () => {
  const first = selectLocalCapabilityProfiles("");
  first.push("poisoned_profile");
  assert.deepEqual(selectLocalCapabilityProfiles(""), []);
  assert.deepEqual(buildLocalCapabilityGuides("  "), []);
  assert.deepEqual(resolveLocalCapabilityProfiles("").selectedProfiles, []);
  assert.deepEqual(resolveLocalCapabilityProfiles("").profiles, []);
});
