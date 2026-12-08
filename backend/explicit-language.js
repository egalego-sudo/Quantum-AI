/**
 * Detects a programming language only when the user names it as the target of a
 * code task (for example "in Python", "Kotlin code", "Python में कोड").
 * A bare mention ("What is Python used for?") is not treated as a target.
 * Never looks at attached file contents: callers pass only the user's own prompt.
 */
import { getLanguageInstructions, normalizeLanguage } from "./language-support.js";

const SUPPORTED_TERMS = {
  python: ["python", "पायथन", "पाइथन"],
  kotlin: ["kotlin", "कोटलिन"],
  java: ["java", "जावा"],
  javascript: ["javascript", "node\\.?js", "js", "जावास्क्रिप्ट"],
  cpp: ["c\\+\\+", "cpp", "सी\\+\\+"],
  rust: ["rust", "रस्ट"]
};

// Languages that are NOT supported. Naming one as the target must produce a question, not a guess.
const UNSUPPORTED_TERMS = {
  csharp: ["c#", "csharp", "c sharp", "सी शार्प", "सी#"],
  typescript: ["typescript", "टाइपस्क्रिप्ट"],
  go: ["golang", "go"],
  swift: ["swift"],
  php: ["php"]
};

const TARGET_CUE = "(?:in|using|with|इन|में)";
const CODE_NOUN = "(?:code|program|script|function|class|app|module|file|project|कोड|प्रोग्राम|स्क्रिप्ट|फ़ंक्शन)";
const LEFT_BOUNDARY = "(?<![\\p{L}\\p{N}_])";
const RIGHT_BOUNDARY = "(?![\\p{L}\\p{N}_])";

function patternsFor(terms) {
  return terms.flatMap(term => [
    new RegExp(LEFT_BOUNDARY + TARGET_CUE + "\\s+" + term + RIGHT_BOUNDARY, "iu"),
    new RegExp(LEFT_BOUNDARY + term + "\\s+" + CODE_NOUN + RIGHT_BOUNDARY, "iu"),
    new RegExp(LEFT_BOUNDARY + term + "\\s*में" + RIGHT_BOUNDARY, "iu"),
    new RegExp(LEFT_BOUNDARY + term + "\\s+(?:में|मे)" + RIGHT_BOUNDARY, "iu"),
    // Conversion target: "convert ... to Kotlin", "port this to TypeScript".
    new RegExp(LEFT_BOUNDARY + "(?:convert|port|translate|migrate|rewrite)\\b[^.?!]*?\\b(?:to|into)\\s+" + term + RIGHT_BOUNDARY, "iu")
  ]);
}

const COMPILED = {
  supported: Object.entries(SUPPORTED_TERMS).map(([id, terms]) => ({ id, patterns: patternsFor(terms) })),
  unsupported: Object.entries(UNSUPPORTED_TERMS).map(([id, terms]) => ({ id, patterns: patternsFor(terms) }))
};

/**
 * @param {unknown} prompt the user's own text only
 * @returns {{ status: "none" | "supported" | "unsupported" | "ambiguous", language: string | null, mentions: string[] }}
 */
export function detectExplicitLanguage(prompt) {
  if (typeof prompt !== "string" || prompt.trim() === "") {
    return { status: "none", language: null, mentions: [] };
  }
  const supported = COMPILED.supported.filter(l => l.patterns.some(p => p.test(prompt))).map(l => l.id);
  const unsupported = COMPILED.unsupported.filter(l => l.patterns.some(p => p.test(prompt))).map(l => l.id);
  const mentions = [...supported, ...unsupported];

  if (unsupported.length > 0) {
    return { status: "unsupported", language: null, mentions };
  }
  if (supported.length === 0) {
    return { status: "none", language: null, mentions };
  }
  if (supported.length > 1) {
    return { status: "ambiguous", language: null, mentions };
  }
  return { status: "supported", language: normalizeLanguage(supported[0]), mentions };
}

/**
 * Builds a prompt addition from the original user prompt only.
 * Unsupported languages may still be discussed conceptually; code in them is not generated.
 * @param {unknown} originalUserPrompt
 * @returns {string}
 */
export function buildExplicitLanguageGuide(originalUserPrompt) {
  const detection = detectExplicitLanguage(originalUserPrompt);
  if (detection.status === "none") return "";

  if (detection.status === "supported") {
    const result = getLanguageInstructions(detection.language);
    return result.supported
      ? "PROGRAMMING LANGUAGE REQUIREMENT (explicit user target):\n" + result.instructions
      : "";
  }

  if (detection.status === "unsupported") {
    return "PROGRAMMING LANGUAGE CLARIFICATION REQUIRED: The user explicitly requested an unsupported programming language. Do not generate code in that language and do not silently substitute another language. You may still explain concepts or answer non-code parts. If code generation is requested, ask the user to choose one of the supported languages before writing code.";
  }

  return "PROGRAMMING LANGUAGE CLARIFICATION REQUIRED: The user named multiple supported programming languages as targets. Do not guess which one is intended. You may answer non-code parts, but ask the user to clarify the target language before generating code.";
}
