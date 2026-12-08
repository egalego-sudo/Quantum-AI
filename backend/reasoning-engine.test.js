import test from "node:test";
import assert from "node:assert/strict";
import { buildReasoningInstructions, extractCurrentUserRequest, selectReasoningModes } from "./reasoning-engine.js";

test("detects multiple relevant modes in a Hindi root-cause coding request", () => {
  const modes = selectReasoningModes("Android ऐप में error का root cause खोजकर code fix और regression test करो");
  assert.ok(modes.includes("root_cause"));
  assert.ok(modes.includes("software_engineering"));
});

test("selects research and experiment checks for a scientific hypothesis", () => {
  const modes = selectReasoningModes("इस वैज्ञानिक hypothesis पर research करके experiment design करो");
  assert.ok(modes.includes("research"));
  assert.ok(modes.includes("experiment"));
  assert.ok(modes.includes("scientific_analysis"));
});

test("AI model guidance warns against equating orchestration with trained capability", () => {
  const guide = buildReasoningInstructions("Build a Transformer foundation model with RAG and quantization");
  assert.match(guide, /prompt orchestration from trained model capability/i);
  assert.match(guide, /benchmark evidence/i);
});

test("logic verification checks premises, validity, fallacies and counterexamples", () => {
  const guide = buildReasoningInstructions("इस तर्क में विरोधाभास और कुतर्क खोजकर सही या गलत निष्कर्ष बताओ");
  assert.match(guide, /explicit premises and conclusion/i);
  assert.match(guide, /counterexamples/i);
});

test("pattern analysis separates signal from noise and correlation from causation", () => {
  const guide = buildReasoningInstructions("इस डेटा में pattern और trend पहचानो");
  assert.match(guide, /signal from noise/i);
  assert.match(guide, /correlation alone/i);
});

test("cross-domain synthesis states domain assumptions and limits", () => {
  const guide = buildReasoningInstructions("विज्ञान और अर्थशास्त्र के अलग-अलग विषयों का ज्ञान जोड़ो");
  assert.match(guide, /domain boundaries/i);
});

test("creative synthesis compares novel ideas by feasibility and testability", () => {
  const guide = buildReasoningInstructions("तीन नए विचार और वैकल्पिक समाधान बनाओ");
  assert.match(guide, /testability/i);
});

test("decision guidance compares trade-offs and reversibility", () => {
  const guide = buildReasoningInstructions("इन तीन विकल्पों की तुलना करके निर्णय बताओ");
  assert.match(guide, /reversibility/i);
  assert.match(guide, /trade-offs/i);
});

test("history and archaeology guidance distinguishes evidence types and dating", () => {
  const guide = buildReasoningInstructions("इतिहास और पुरातत्व के प्रमाणों का कालक्रम सहित विश्लेषण करो");
  assert.match(guide, /primary sources/i);
  assert.match(guide, /dating method/i);
});

test("law and finance guidance requires jurisdiction, date and risk disclosure", () => {
  const guide = buildReasoningInstructions("भारत में इस कानूनी और वित्तीय नियम की जानकारी दो");
  assert.match(guide, /jurisdiction, date and assumptions/i);
  assert.match(guide, /individualized legal, tax or investment advice/i);
});

test("philosophy and social-science guidance separates value and empirical claims", () => {
  const guide = buildReasoningInstructions("दर्शन और मनोविज्ञान के इस प्रश्न की तुलना करो");
  assert.match(guide, /value judgment/i);
  assert.match(guide, /cultural context/i);
});

test("language and literature guidance distinguishes translation from interpretation", () => {
  const guide = buildReasoningInstructions("इस प्राचीन साहित्य का भाषावैज्ञानिक और अनुवाद विश्लेषण करो");
  assert.match(guide, /literal translation from interpretation/i);
});

test("astronomy guidance requires reference frames and observational limits", () => {
  const guide = buildReasoningInstructions("खगोल विज्ञान में इस ब्रह्मांडीय दूरी की गणना करो");
  assert.match(guide, /reference frame/i);
});

test("mathematics guidance requires derivation and proof boundaries", () => {
  const guide = buildReasoningInstructions("calculus theorem का proof दीजिए");
  assert.match(guide, /verifiable derivation/i);
});

test("computer science guidance checks complexity and invariants", () => {
  const guide = buildReasoningInstructions("Analyze this distributed system algorithm and its complexity");
  assert.match(guide, /time\/space complexity/i);
});

test("education guidance includes learner level and misconception check", () => {
  const guide = buildReasoningInstructions("मुझे calculus शुरुआती स्तर से समझाइए");
  assert.match(guide, /starting level/i);
  assert.match(guide, /misconception check/i);
});

test("general requests receive a general quality checklist", () => {
  const guide = buildReasoningInstructions("नमस्ते");
  assert.match(guide, /GENERAL ANALYSIS CHECK/);
});

test("empty prompts produce no injected checklist", () => {
  assert.deepEqual(selectReasoningModes(" "), []);
  assert.equal(buildReasoningInstructions(""), "");
});

test("checklist is bounded to twenty specialized modes", () => {
  const guide = buildReasoningInstructions("AI model research hypothesis experiment code debugging physics decision strategy");
  const specialized = guide.split("\n").filter(line => line.includes(" CHECK:")).length;
  assert.ok(specialized <= 20);
});

test("software engineering guidance covers HDL and verification boundaries", () => {
  const guide = buildReasoningInstructions("Write a SystemVerilog UART testbench and synthesizable RTL");
  assert.match(guide, /Verilog\/SystemVerilog/i);
  assert.match(guide, /synthesizable RTL from testbench-only code/i);
});

test("software engineering guidance covers Kotlin platform and security", () => {
  const guide = buildReasoningInstructions("Implement a Kotlin Android API client with secure token storage");
  assert.match(guide, /Java\/Kotlin/i);
  assert.match(guide, /secret handling/i);
});

test("recognizes every requested programming language family", () => {
  const languages = [
    "Python", "JavaScript", "TypeScript", "Java", "Kotlin", "C language", "C++", "C#",
    "CSharp", "Go language", "Golang", "Rust", "PHP", "Swift", "SQL", "HTML", "CSS",
    "Verilog", "SystemVerilog", "Bash"
  ];
  for (const language of languages) {
    assert.ok(
      selectReasoningModes(language).includes("software_engineering"),
      `language not recognized: ${language}`
    );
  }
});

test("classifies only the current user request, excluding embedded app instructions", () => {
  const wrapped = [
    "[CURRENT USER REQUEST]",
    "मुझे calculus समझाइए",
    "",
    "[QUANTUM AI CONTEXT INTELLIGENCE · selected history]",
    "पुरानी बातचीत में research, root cause, code और experiment शब्द हैं।",
    "",
    "[QUANTUM AI ADVANCED REASONING ARCHITECTURE]",
    "Always analyze root causes, research and experiments."
  ].join("\n");
  const extracted = extractCurrentUserRequest(wrapped);
  assert.equal(extracted, "मुझे calculus समझाइए");
  assert.deepEqual(selectReasoningModes(extracted), ["mathematics", "education"]);
});

test("leaves direct API prompts unchanged when no app wrapper is present", () => {
  assert.equal(extractCurrentUserRequest("Find the root cause of this bug"), "Find the root cause of this bug");
});

test("universal workflow covers decomposition, root cause, alternatives and verification", () => {
  const guide = buildReasoningInstructions("एक जटिल समस्या का चरण-दर-चरण समाधान, मूल कारण, विकल्प और सत्यापन बताओ");
  assert.match(guide, /UNIVERSAL REASONING WORKFLOW/);
  assert.match(guide, /decompose complex work into testable parts/i);
  assert.match(guide, /root causes/i);
  assert.match(guide, /contradictions, counterexamples and edge cases/i);
  assert.match(guide, /prior-response errors and limitations/i);
});

test("physics mode checks units, conservation laws and measurement uncertainty", () => {
  const guide = buildReasoningInstructions("भौतिकी में quantum mechanics की इस समस्या का विश्लेषण करो");
  assert.match(guide, /PHYSICS CHECK/);
  assert.match(guide, /conservation laws/i);
  assert.match(guide, /measurement uncertainty/i);
});

test("chemistry mode checks reaction balance, stoichiometry and hazards", () => {
  const guide = buildReasoningInstructions("रसायन विज्ञान में इस chemical reaction की stoichiometry जाँचो");
  assert.match(guide, /CHEMISTRY CHECK/);
  assert.match(guide, /atom\/charge conservation/i);
  assert.match(guide, /handling hazards/i);
});

test("biology mode checks study design and species limits", () => {
  const guide = buildReasoningInstructions("जीव विज्ञान में genetics research का मूल्यांकन करो");
  assert.match(guide, /BIOLOGY CHECK/);
  assert.match(guide, /study design, sample size, controls/i);
  assert.match(guide, /species limits/i);
});

test("geography mode checks spatial scale, projections and dates", () => {
  const guide = buildReasoningInstructions("भारत के भूगोल और जलवायु का मानचित्र सहित विश्लेषण करो");
  assert.match(guide, /GEOGRAPHY CHECK/);
  assert.match(guide, /map projections/i);
  assert.match(guide, /data dates/i);
});

test("engineering mode compares safety, reliability and physical test evidence", () => {
  const guide = buildReasoningInstructions("इस engineering design की reliability और safety जाँचो");
  assert.match(guide, /ENGINEERING CHECK/);
  assert.match(guide, /safety factors, reliability/i);
  assert.match(guide, /physical testing as distinct evidence levels/i);
});
test("the QUANTUM AI product name alone does not trigger physics guidance", () => {
  assert.equal(selectReasoningModes("QUANTUM AI ऐप की सामान्य स्थिति बताओ").includes("physics"), false);
  assert.equal(selectReasoningModes("quantum mechanics में entanglement समझाओ").includes("physics"), true);
});


import { buildCapabilityInstructions, selectCapabilityProfiles } from "./capability-specialization.js";

test("recognizes the requested programming language families", () => {
  const cases = [
    ["Python", "python"], ["JavaScript", "javascript_typescript"], ["TypeScript", "javascript_typescript"],
    ["Java", "java_kotlin"], ["Kotlin", "java_kotlin"], ["C++", "c_cpp"], ["C language", "c_cpp"],
    ["C#", "csharp"], ["Go language", "go"], ["Rust programming", "rust"], ["PHP", "php"], ["Swift language", "swift"],
    ["SQL", "sql"], ["HTML", "html_css"], ["CSS", "html_css"], ["Verilog", "verilog_systemverilog"],
    ["SystemVerilog", "verilog_systemverilog"], ["Bash", "bash"]
  ];
  for (const [prompt, expected] of cases) assert.ok(selectCapabilityProfiles(prompt).includes(expected), "missing profile: " + prompt);
});

test("builds progressive learning paths from foundations to expert assessment", () => {
  const guide = buildCapabilityInstructions("मुझे गणित शुरुआत से विशेषज्ञ स्तर तक सीखने का मार्ग दीजिए");
  assert.match(guide, /PROGRESSIVE LEARNING PATH/);
  assert.match(guide, /foundations, core concepts, applied intermediate work and advanced\/expert topics/i);
  assert.match(guide, /mastery criteria/i);
});

test("limits mixed app prompts and still recognizes each app workflow specifically", () => {
  const mixed = selectCapabilityProfiles("Build an Android app, website, web application, backend REST API and database");
  assert.ok(mixed.filter(id => ["android_app", "website", "web_application", "backend_api", "database"].includes(id)).length <= 2);
  for (const [prompt, expected] of [
    ["Build an Android app", "android_app"],
    ["Build a website", "website"],
    ["Build a web application", "web_application"],
    ["Build a backend REST API", "backend_api"],
    ["Design a database schema", "database"]
  ]) assert.ok(selectCapabilityProfiles(prompt).includes(expected), "missing profile: " + expected);
});

test("implementation checklist distinguishes drafting, commits, builds and verified tests", () => {
  const guide = buildCapabilityInstructions("Create a Kotlin Android app with SQL database");
  assert.match(guide, /code drafted, code committed, build executed, tests executed and results independently verified/i);
  assert.match(guide, /physical device when available/i);
});

test("empty prompts do not add capability instructions", () => {
  assert.deepEqual(selectCapabilityProfiles(" "), []);
  assert.equal(buildCapabilityInstructions(""), "");
});


test("software mode uses word boundaries and avoids generic C/Go matches", () => {
  for (const prompt of ["encode this value", "barcode scanner", "go to market strategy", "C is a musical note"]) {
    assert.equal(
      selectReasoningModes(prompt).includes("software_engineering"),
      false,
      `unexpected software mode for: ${prompt}`
    );
  }
  for (const prompt of ["code review", "C language", "Go language", "C++ compiler"]) {
    assert.equal(
      selectReasoningModes(prompt).includes("software_engineering"),
      true,
      `software mode not detected for: ${prompt}`
    );
  }
});

test("generic Hindi what-is/how-it-works questions do not force education mode", () => {
  assert.equal(selectReasoningModes("यह क्या है?").includes("education"), false);
  assert.equal(selectReasoningModes("यह कैसे काम करता है?").includes("education"), false);
  assert.equal(selectReasoningModes("इसे समझाइए").includes("education"), true);
});


test("ordinary prompts do not trigger broad reasoning modes", () => {
  const cases = [
    ["Explain how photosynthesis works", "education"],
    ["Write a Python script to rename files", "language_literature"],
    ["इस ऐप का प्रयोग कैसे करें?", "experiment"],
    ["What is Ohm's law?", "law_finance_economics"],
    ["Show me the chat history of my last session", "history_archaeology"],
    ["Explain genetic algorithms for optimization", "biology"],
    ["What design pattern should I use for a plugin system?", "pattern_analysis"],
    ["Is this a social engineering attack?", "engineering"],
    ["Which mechanics does the car need?", "physics"],
    ["What does the word evolution mean?", "biology"],
    ["Explain the complexity of this situation", "computer_science"],
    ["This pattern is useful", "pattern_analysis"]
  ];
  for (const [prompt, forbidden] of cases) {
    assert.equal(selectReasoningModes(prompt).includes(forbidden), false, prompt);
  }
});

test("specific scientific terms still select their domain modes", () => {
  const cases = [
    ["Explain photosynthesis", "biology"],
    ["How does DNA replication work?", "biology"],
    ["What is RNA?", "biology"],
    ["Explain enzymes in digestion", "biology"],
    ["Describe mitosis in cells", "biology"],
    ["What is a genetic disorder?", "biology"],
    ["Explain quantum mechanics", "physics"],
    ["Analyze fluid mechanics", "physics"],
    ["Design a scientific experiment", "experiment"],
    ["प्रयोगशाला में वैज्ञानिक प्रयोग की योजना बनाइए", "experiment"],
    ["जीव विज्ञान में कोशिका विभाजन समझाइए", "biology"],
    ["इस engineering design की reliability जाँचें", "engineering"],
    ["भारत के इतिहास का विश्लेषण करें", "history_archaeology"],
    ["इस कानूनी प्रभाव का विश्लेषण करें", "law_finance_economics"],
    ["इस डेटा में pattern और trend पहचानो", "pattern_analysis"]
  ];
  for (const [prompt, expected] of cases) {
    assert.ok(selectReasoningModes(prompt).includes(expected), prompt);
  }
});

test("general scientific fallback is used only without a specific domain", () => {
  assert.ok(selectReasoningModes("Explain the scientific method").includes("scientific_analysis"));
  assert.equal(selectReasoningModes("Explain photosynthesis").includes("scientific_analysis"), false);
  assert.equal(selectReasoningModes("What is Ohm's law?").includes("scientific_analysis"), false);
});

test("public reasoning exports and instruction behavior remain stable", () => {
  assert.deepEqual(selectReasoningModes(""), []);
  assert.equal(typeof buildReasoningInstructions, "function");
  assert.match(buildReasoningInstructions("Explain photosynthesis"), /BIOLOGY CHECK/);
  assert.match(buildReasoningInstructions("नमस्ते"), /GENERAL ANALYSIS CHECK/);
});


test("logic verification includes formal logic, contradictions and inconsistency while excluding ambiguous phrases", () => {
  for (const prompt of [
    "What is the proof of concept for this startup idea?",
    "Explain the business logic in this function",
    "The proof is attached"
  ]) {
    assert.equal(selectReasoningModes(prompt).includes("logic_verification"), false, prompt);
  }
  for (const prompt of [
    "Find the logical fallacy in this argument",
    "Summarize the logical fallacies in this argument",
    "Check the logic proof of this theorem",
    "Is this a valid argument?",
    "Explain circular reasoning",
    "There is a contradiction in the data",
    "The dataset is inconsistent",
    "Use formal logic to evaluate this claim",
    "विरोधाभास",
    "असंगति",
    "इस तर्क में विरोधाभास और कुतर्क खोजो"
  ]) {
    assert.equal(selectReasoningModes(prompt).includes("logic_verification"), true, prompt);
  }
});

test("software mode excludes generic build/program language and detects concrete app builds", () => {
  for (const prompt of [
    "Build a team for the new product",
    "Which TV program should I watch tonight?"
  ]) {
    assert.equal(selectReasoningModes(prompt).includes("software_engineering"), false, prompt);
  }
  for (const prompt of [
    "Build an app for my business",
    "Build a web app with a login page",
    "Build a mobile project",
    "Write a program in Python",
    "Write a program to rename files",
    "Create a build pipeline"
  ]) {
    assert.equal(selectReasoningModes(prompt).includes("software_engineering"), true, prompt);
  }
});

test("education from-scratch phrase is restricted to learning intent", () => {
  assert.equal(selectReasoningModes("शुरुआत से सोचो").includes("education"), false);
  assert.equal(selectReasoningModes("शुरुआत से सीखना है").includes("education"), true);
});
