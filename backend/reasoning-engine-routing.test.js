import test from "node:test";
import assert from "node:assert/strict";
import { buildReasoningInstructions, extractCurrentUserRequest, selectReasoningModes } from "./reasoning-engine.js";

// Curated routing set: positive and hard-negative examples in English and Hindi.
// This is a deterministic regression set, not a claim of production precision/recall.
const cases = [
  ["Find the root cause of this runtime error", ["root_cause"]],
  ["इस समस्या का मूल कारण खोजिए", ["root_cause"]],
  ["The bug report includes a stack trace", ["root_cause"]],
  ["सर्वर की त्रुटि संदेश की जाँच करें", ["root_cause"]],
  ["Prove this logical argument is valid", ["logic_verification"]],
  ["इस तर्क में विरोधाभास खोजिए", ["logic_verification"]],
  ["Identify recurring patterns in this dataset", ["pattern_analysis"]],
  ["डेटा में दोहराव और रुझान पहचानिए", ["pattern_analysis"]],
  ["Combine concepts across different disciplines", ["cross_domain_synthesis"]],
  ["अलग-अलग विषयों का ज्ञान एकीकृत करें", ["cross_domain_synthesis"]],
  ["Brainstorm a novel concept for this problem", ["creative_synthesis"]],
  ["इस समस्या के लिए नए विचार दीजिए", ["creative_synthesis"]],
  ["Compare these two options and decide", ["decision"]],
  ["इन विकल्पों की तुलना करके निर्णय बताइए", ["decision"]],
  ["Create a peer-reviewed literature review", ["research"]],
  ["इस विषय पर शोधपत्र और संदर्भ दीजिए", ["research"]],
  ["Design an experiment to test this hypothesis", ["experiment"]],
  ["इस परिकल्पना का प्रयोग द्वारा परीक्षण करें", ["experiment"]],
  ["Review this Kotlin Android API implementation", ["software_engineering"]],
  ["JavaScript backend में code review करें", ["software_engineering"]],
  ["Design a transformer foundation model", ["ai_engineering"]],
  ["AI agent के retrieval workflow का मूल्यांकन करें", ["ai_engineering"]],
  ["Explain quantum mechanics and conservation laws", ["physics"]],
  ["भौतिकी के इस प्रश्न में SI units जाँचिए", ["physics"]],
  ["Balance this chemical reaction", ["chemistry"]],
  ["रसायन विज्ञान में मोलरिटी की गणना करें", ["chemistry"]],
  ["Evaluate this genetics study", ["biology"]],
  ["जीव विज्ञान में कोशिका का कार्य समझाइए", ["biology"]],
  ["Analyze the geography of this region", ["geography"]],
  ["भारत के भूगोल का मानचित्र सहित वर्णन करें", ["geography"]],
  ["Review this mechanical engineering design", ["engineering"]],
  ["इंजीनियरिंग डिजाइन की सुरक्षा जाँचें", ["engineering"]],
  ["Assess the historical evidence and chronology", ["history_archaeology"]],
  ["पुरातत्व के शिलालेखों का कालक्रम बताइए", ["history_archaeology"]],
  ["Explain this philosophical argument", ["philosophy_ethics"]],
  ["नीतिशास्त्र के इस दार्शनिक प्रश्न पर विचार करें", ["philosophy_ethics"]],
  ["Explain the legal implications of this contract", ["law_finance_economics"]],
  ["भारत में आयकर की दर और कानून समझाइए", ["law_finance_economics"]],
  ["Evaluate this psychology study", ["social_sciences"]],
  ["समाजशास्त्र के इस अध्ययन का मूल्यांकन करें", ["social_sciences"]],
  ["Analyze the grammar and translation", ["language_literature"]],
  ["इस साहित्य का अनुवाद और व्याकरण जाँचिए", ["language_literature"]],
  ["Explain the astronomy observation", ["astronomy_space"]],
  ["खगोल विज्ञान में इस आकाशीय पिंड का अध्ययन करें", ["astronomy_space"]],
  ["Prove this algebra theorem", ["mathematics"]],
  ["इस गणितीय प्रमेय का प्रमाण दीजिए", ["mathematics"]],
  ["Analyze the algorithm time complexity", ["computer_science"]],
  ["डेटा संरचना और एल्गोरिदम समझाइए", ["computer_science"]],
  ["Teach me calculus from beginner level", ["mathematics", "education"]],
  ["मुझे विज्ञान का यह सिद्धांत समझाइए", ["scientific_analysis", "education"]],
  ["Explain the scientific method", ["scientific_analysis"]],
  ["यह काम कर दो", [], ["law_finance_economics"]],
  ["Go to the market after lunch", [], ["law_finance_economics", "software_engineering"]],
  ["The agent arrived late", [], ["ai_engineering"]],
  ["This ordinary error is annoying", [], ["root_cause"]],
  ["The machine breaks every morning", [], ["root_cause"]],
  ["My strategy for the weekend is simple", [], ["decision"]],
  ["The word history appears in this sentence", [], ["history_archaeology"]],
  ["The court is visible in the photograph", [], ["law_finance_economics"]],
  ["A market exists near my home", [], ["law_finance_economics"]],
  ["कर दो और फिर घर चलें", [], ["law_finance_economics"]],
  ["This is a simple greeting", []]
];

test("routing regression set covers 62 Hindi and English positive/negative examples", () => {
  assert.equal(cases.length, 62);
  const failures = [];
  for (const [prompt, expected, forbidden = []] of cases) {
    const actual = selectReasoningModes(prompt);
    for (const mode of expected) {
      if (!actual.includes(mode)) failures.push(`expected ${mode} for: ${prompt}; got ${actual.join(",")}`);
    }
    for (const mode of forbidden) {
      if (actual.includes(mode)) failures.push(`unexpected ${mode} for: ${prompt}; got ${actual.join(",")}`);
    }
  }
  assert.deepEqual(failures, [], failures.join("\\n"));
});

test("specific science domains suppress the generic scientific fallback", () => {
  for (const prompt of ["physics and calculus", "रसायन विज्ञान में अभिक्रिया", "biology research"]) {
    const modes = selectReasoningModes(prompt);
    assert.equal(modes.includes("scientific_analysis"), false, prompt);
  }
  assert.equal(selectReasoningModes("Explain the scientific method").includes("scientific_analysis"), true);
});

test("selection and generated guides use the same extracted user request", () => {
  const wrapped = [
    "[CURRENT USER REQUEST]",
    "मुझे calculus समझाइए",
    "",
    "[QUANTUM AI CONTEXT INTELLIGENCE · selected history]",
    "पुराने संदर्भ में research, root cause, backend, agent और finance शब्द हैं।",
    "",
    "[QUANTUM AI ADVANCED REASONING ARCHITECTURE]",
    "Always analyze physics, code, law, history and strategy."
  ].join("\n");
  const request = extractCurrentUserRequest(wrapped);
  assert.equal(request, "मुझे calculus समझाइए");
  assert.deepEqual(selectReasoningModes(wrapped), selectReasoningModes(request));
  const guide = buildReasoningInstructions(wrapped);
  assert.match(guide, /MATHEMATICS:/);
  assert.match(guide, /EDUCATION CHECK:/);
  assert.doesNotMatch(guide, /ROOT-CAUSE CHECK:|SOFTWARE ENGINEERING CHECK:|LAW\/FINANCE\/ECONOMICS:/);
});

test("both public selectors remain aligned for wrapped and direct prompts", () => {
  for (const prompt of [
    "Find the root cause of a Kotlin bug",
    "इस तर्क का प्रमाण दीजिए",
    "Explain quantum mechanics",
    "यह काम कर दो"
  ]) {
    const selected = selectReasoningModes(prompt);
    const guide = buildReasoningInstructions(prompt);
    assert.ok(Array.isArray(selected));
    for (const mode of selected) {
      const marker = {
        root_cause: "ROOT-CAUSE CHECK:",
        logic_verification: "LOGIC VERIFICATION:",
        software_engineering: "SOFTWARE ENGINEERING CHECK:",
        physics: "PHYSICS CHECK:",
        mathematics: "MATHEMATICS:",
        law_finance_economics: "LAW/FINANCE/ECONOMICS:"
      }[mode];
      if (marker) assert.ok(guide.includes(marker), `guide missing ${mode}`);
    }
  }
});
