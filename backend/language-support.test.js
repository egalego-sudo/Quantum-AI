import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeLanguage,
  getLanguageInstructions,
  listSupportedLanguages,
  SUPPORTED_LANGUAGE_IDS
} from "./language-support.js";

test("registers all six requested languages", () => {
  assert.equal(listSupportedLanguages().length, 6);
  assert.deepEqual(SUPPORTED_LANGUAGE_IDS, ["python", "kotlin", "java", "javascript", "cpp", "rust"]);
});

test("normalizes language aliases", () => {
  assert.equal(normalizeLanguage("py"), "python");
  assert.equal(normalizeLanguage("KT"), "kotlin");
  assert.equal(normalizeLanguage("js"), "javascript");
  assert.equal(normalizeLanguage("node"), "javascript");
  assert.equal(normalizeLanguage("node.js"), "javascript");
  assert.equal(normalizeLanguage("C++"), "cpp");
  assert.equal(normalizeLanguage("c plus plus"), "cpp");
  assert.equal(normalizeLanguage("rs"), "rust");
});

test("canonical ids normalize to themselves, case and whitespace insensitive", () => {
  for (const id of SUPPORTED_LANGUAGE_IDS) {
    assert.equal(normalizeLanguage(id), id);
    assert.equal(normalizeLanguage("  " + id.toUpperCase() + "  "), id);
  }
});

test("C# is unsupported and never resolves to Java", () => {
  assert.equal(normalizeLanguage("c#"), null);
  assert.equal(normalizeLanguage("C#"), null);
  const result = getLanguageInstructions("C#");
  assert.equal(result.supported, false);
  assert.equal(result.language, null);
});

test("returns language-specific instructions", () => {
  for (const language of ["python", "kotlin", "java", "javascript", "cpp", "rust"]) {
    const result = getLanguageInstructions(language);
    assert.equal(result.supported, true);
    assert.ok(result.instructions.length > 20);
  }
});

test("alias returns the canonical display name", () => {
  assert.equal(getLanguageInstructions("kt").language, "Kotlin");
  assert.equal(getLanguageInstructions("C++").language, "C++");
});

test("does not guess unknown languages", () => {
  const result = getLanguageInstructions("unknown-language");
  assert.equal(result.supported, false);
  assert.equal(result.language, null);
  assert.match(result.instructions, /Do not guess/);
});

test("prototype property names are not treated as languages", () => {
  for (const name of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
    assert.equal(normalizeLanguage(name), null, name);
    assert.equal(getLanguageInstructions(name).supported, false, name);
  }
});

test("rejects non-string and empty input", () => {
  assert.equal(normalizeLanguage(null), null);
  assert.equal(normalizeLanguage(123), null);
  assert.equal(normalizeLanguage(undefined), null);
  assert.equal(normalizeLanguage("   "), null);
  assert.equal(getLanguageInstructions(null).supported, false);
});

test("results are frozen so callers cannot mutate the registry", () => {
  const result = getLanguageInstructions("python");
  assert.ok(Object.isFrozen(result));
  assert.throws(() => { result.instructions = "changed"; }, TypeError);
});
