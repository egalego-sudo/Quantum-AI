/**
 * Language registry for QUANTUM AI code tasks.
 *
 * Only the six languages listed in LANGUAGE_RULES are supported. Anything else,
 * including languages that are close to a supported one (such as C#), is reported
 * as unsupported, so the caller asks the user instead of silently guessing.
 */

/** @typedef {{ supported: true, language: string, instructions: string } | { supported: false, language: null, instructions: string }} LanguageInstructions */

const LANGUAGE_RULES = Object.freeze({
  python: {
    name: "Python",
    instructions: "Use idiomatic Python, type hints where useful, clear functions, and safe standard-library APIs. Include runnable examples and tests."
  },
  kotlin: {
    name: "Kotlin",
    instructions: "Use idiomatic Kotlin, null safety, coroutines when appropriate, and Android lifecycle awareness for Android code."
  },
  java: {
    name: "Java",
    instructions: "Use modern Java, explicit types, appropriate interfaces, exception handling, and maintainable object-oriented design."
  },
  javascript: {
    name: "JavaScript",
    instructions: "Use modern ES modules, async/await, input validation, and avoid unsafe dynamic execution."
  },
  cpp: {
    name: "C++",
    instructions: "Use modern C++, RAII, standard containers, const correctness, and avoid undefined behavior."
  },
  rust: {
    name: "Rust",
    instructions: "Use idiomatic Rust, ownership and borrowing correctly, Result for recoverable errors, and avoid unnecessary unsafe blocks."
  }
});

// Aliases map only to supported languages. "c#" is deliberately absent:
// it must not resolve to Java.
const ALIASES = Object.freeze({
  py: "python",
  kt: "kotlin",
  js: "javascript",
  node: "javascript",
  "node.js": "javascript",
  "c++": "cpp",
  "c plus plus": "cpp",
  rs: "rust"
});

const UNSUPPORTED_INSTRUCTIONS =
  "Ask the user which programming language they want from the supported list. Do not guess.";

export const SUPPORTED_LANGUAGE_IDS = Object.freeze(Object.keys(LANGUAGE_RULES));

/**
 * @param {unknown} value
 * @returns {string | null} canonical id, or null when unsupported or not a string
 */
export function normalizeLanguage(value) {
  if (typeof value !== "string") return null;
  const collapsed = value.trim().toLowerCase().replace(/\s+/g, " ");
  if (collapsed === "") return null;
  const candidate = Object.hasOwn(ALIASES, collapsed) ? ALIASES[collapsed] : collapsed;
  return Object.hasOwn(LANGUAGE_RULES, candidate) ? candidate : null;
}

/**
 * @param {unknown} language
 * @returns {LanguageInstructions}
 */
export function getLanguageInstructions(language) {
  const id = normalizeLanguage(language);
  if (id === null) {
    return Object.freeze({ supported: false, language: null, instructions: UNSUPPORTED_INSTRUCTIONS });
  }
  const rule = LANGUAGE_RULES[id];
  return Object.freeze({ supported: true, language: rule.name, instructions: rule.instructions });
}

/** @returns {{ id: string, name: string }[]} */
export function listSupportedLanguages() {
  return Object.entries(LANGUAGE_RULES).map(([id, item]) => ({ id, name: item.name }));
}
