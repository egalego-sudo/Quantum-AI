import test from "node:test";
import assert from "node:assert/strict";
import { detectExplicitLanguage as d, buildExplicitLanguageGuide } from "./explicit-language.js";

test("explicit target language is detected", () => {
  assert.deepEqual(d("Write a function in Python that sorts a list"), { status: "supported", language: "python", mentions: ["python"] });
  assert.equal(d("Kotlin code for a login screen").status, "supported");
  assert.equal(d("Python में कोड लिखिए").language, "python");
});

test("bare mention is not a target", () => {
  assert.equal(d("What is Python used for?").status, "none");
  assert.equal(d("Compare Rust and Go history").status, "none");
  assert.equal(d("Go to the settings page").status, "none");
});

test("C# is reported as unsupported, never as Java", () => {
  const r = d("Write a C# class for a bank account");
  assert.equal(r.status, "unsupported");
  assert.equal(r.language, null);
  assert.equal(d("C# में कोड लिखो").status, "unsupported");
});

test("C++ punctuation is recognized as a target", () => {
  assert.equal(d("Write a C++ class").status, "supported");
  assert.equal(d("Write a सी++ प्रोग्राम").language, "cpp");
});

test("multiple supported targets are ambiguous", () => {
  assert.equal(d("Convert this Python code to Kotlin").status, "ambiguous");
});

test("supported plus unsupported target asks rather than guesses", () => {
  assert.equal(d("Port this Java code to TypeScript").status, "unsupported");
});

test("JavaScript is not confused with Java", () => {
  assert.equal(d("Write this in JavaScript").language, "javascript");
  assert.equal(d("Write this in Java").language, "java");
});

test("conversion targets are detected", () => {
  assert.equal(d("Convert this to Kotlin").language, "kotlin");
  assert.equal(d("Rewrite this in C#").status, "unsupported");
});

test("empty, non-string and no-mention prompts", () => {
  assert.equal(d("").status, "none");
  assert.equal(d(null).status, "none");
  assert.equal(d("Explain photosynthesis").status, "none");
});

test("language guide is absent for none and specific for supported", () => {
  assert.equal(buildExplicitLanguageGuide("What is Python used for?"), "");
  assert.match(buildExplicitLanguageGuide("Write Python code"), /PROGRAMMING LANGUAGE REQUIREMENT/);
  assert.match(buildExplicitLanguageGuide("Write Python code"), /idiomatic Python/);
});

test("unsupported guide blocks substitution but permits explanations", () => {
  const guide = buildExplicitLanguageGuide("Write C# code");
  assert.match(guide, /Do not generate code in that language/);
  assert.match(guide, /do not silently substitute/);
  assert.match(guide, /explain concepts/);
  assert.doesNotMatch(guide, /Java/);
});

test("ambiguous guide asks for clarification without guessing", () => {
  const guide = buildExplicitLanguageGuide("Convert this Python code to Kotlin");
  assert.match(guide, /multiple supported programming languages/);
  assert.match(guide, /ask the user to clarify/);
});
