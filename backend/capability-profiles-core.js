/**
 * Pure local capability-profile resolution.
 * Checklists are task-framing aids, not guarantees of model competence.
 */
const LANGUAGE_PROFILES = [
  { id: "python", pattern: /\bpython\b/i, guide: "PYTHON: target the stated Python version; use type hints where useful, pathlib/context managers, explicit exceptions, deterministic tests, dependency pinning and safe subprocess/file handling." },
  { id: "javascript_typescript", pattern: /\b(?:javascript|typescript|node\.js|nodejs)\b|\b(?:react|next\.js)\s+(?:app|application|component|project|framework|code)\b|\b(?:node|react|next)\s+(?:runtime|server|framework|application|component|project|code)\b/i, guide: "JAVASCRIPT/TYPESCRIPT: state runtime and module system; prefer TypeScript strictness when requested; validate untrusted input; handle async failures and cancellation; avoid unsafe HTML/eval; test browser and server behavior separately." },
  { id: "java_kotlin", pattern: /\bjava\b|\bkotlin\b|\bandroid\b|\bjetpack compose\b/i, guide: "JAVA/KOTLIN: state JDK/Android/Gradle versions; follow lifecycle and threading rules; use structured concurrency; handle nullability and errors; keep secrets out of source; test domain, UI and persistence layers." },
  { id: "c_cpp", matches: value => /\bc\+\+(?![a-z0-9_])/i.test(value) || /\bC\s+(?:program|programming|language|code|compiler|source|function|header|project)\b/.test(value) || /\bC(?:11|17|23)\b/.test(value), guide: "C/C++: state language standard and compiler; define ownership and lifetimes; avoid undefined behavior, unchecked arithmetic and unsafe buffers; use sanitizers/static analysis where available; test boundary conditions." },
  { id: "csharp", pattern: /\bc#(?![a-z0-9_])|\bc-sharp\b|\bcsharp\b|\bdotnet\b/i, guide: "C#: state .NET target; use nullable reference types, async cancellation, deterministic disposal and safe serialization; validate external input; test API contracts and concurrency." },
  { id: "go", pattern: /\bgolang\b|\bgo\s+(?:language|programming|module|routine|service)\b/i, guide: "GO: state Go version; propagate context cancellation and deadlines; handle errors; close resources; avoid goroutine leaks and data races; use race detection when available." },
  { id: "rust", pattern: /\b(?:rust\s+(?:language|code|program|programming|compiler|project|crate)|cargo\.toml|rustc)\b/i, guide: "RUST: state edition/toolchain; make ownership and borrowing explicit; minimize unsafe blocks and document invariants; model errors with Result; test concurrency and boundary cases." },
  { id: "php", pattern: /\bphp\b/i, guide: "PHP: state PHP version/framework; use strict types where practical, parameterized queries, output escaping, CSRF protection and explicit error handling; test authorization and sessions." },
  { id: "swift", pattern: /\b(?:swiftui|swift\s+(?:language|code|program|programming|compiler|project)|xcode\s+swift)\b/i, guide: "SWIFT: state Swift/iOS target; respect actor isolation and Sendable constraints; handle cancellation and value semantics; protect Keychain data; test lifecycle and accessibility." },
  { id: "sql", pattern: /\bsql\b|\bpostgres(?:ql)?\b|\bsqlite\b|\bmysql\b|\bdatabase schema\b/i, guide: "SQL/DATABASE: state engine/version; use parameterized queries, least-privilege roles, transactions and migration rollback plans; inspect query plans; test constraints, isolation and concurrent writes." },
  { id: "html_css", pattern: /\bhtml\b|\bcss\b|\b(?:html|css)\s+(?:accessibility|semantics|layout|styling|forms?)\b|\b(?:accessible|responsive)\s+(?:html|css|website|web page|web layout|frontend)\b|\bresponsive (?:site|design|layout)\b/i, guide: "HTML/CSS: use semantic structure, responsive layouts, keyboard access, visible focus, sufficient contrast and accessible names; avoid unsafe injection; validate target browsers and viewports." },
  { id: "verilog_systemverilog", pattern: /\bverilog\b|\bsystemverilog\b|\bsv\s+(?:rtl|testbench)\b/i, guide: "VERILOG/SYSTEMVERILOG: distinguish synthesizable RTL from testbench code; define clock/reset assumptions; avoid unintended latches; use assertions and self-checking testbenches; verify corner cases and synthesis constraints." },
  { id: "bash", pattern: /\bbash\b|\bshell script(?:ing)?\b|\bposix shell\b/i, guide: "BASH/SHELL: use safe quoting and arrays; validate arguments; handle signals and temporary files; avoid eval and unsafe word splitting; make scripts idempotent and test failure paths." }
];

const APP_PROFILES = [
  { id: "android_app", pattern: /\bandroid app\b|\bandroid application\b|\bjetpack compose\b/i, guide: "ANDROID APP WORKFLOW: inspect manifest, Gradle, SDK/minSdk, lifecycle, permissions, navigation and persistence; separate UI/domain/data layers; request only task-required permissions; verify debug/release differences and test emulator plus physical device when available." },
  { id: "website", pattern: /\bwebsite\b|\bweb site\b|\bweb page\b|वेबसाइट/i, guide: "WEBSITE WORKFLOW: define routes, content model, responsive breakpoints, accessibility, SEO metadata, loading/error/empty states and browser support; validate links, forms, security headers and production build." },
  { id: "web_application", pattern: /\bweb app(?:lication)?\b|\bfrontend\b|\bfull.?stack\b|वेब एप्लिकेशन/i, guide: "WEB APPLICATION WORKFLOW: define client/server boundaries, authentication/authorization, state transitions, API contracts, validation, CSRF/CORS, observability and end-to-end tests; never trust client-side checks alone." },
  { id: "backend_api", pattern: /\bbackend\b|\bapi\b|\brest api\b|\bgraphql\b|सर्वर विकसित/i, guide: "BACKEND/API WORKFLOW: specify routes, schemas, status codes, authentication, authorization, rate limits, timeouts, idempotency, bounded payloads, secret handling and contract/integration tests." },
  { id: "database", pattern: /\bdatabase\b|\bschema\b|\bmigration\b|\bdata model\b|डेटाबेस/i, guide: "DATABASE WORKFLOW: model entities and constraints; define indexes and query patterns; use transactions and migration safety; plan backup/restore and retention; test integrity, concurrency and rollback." }
];

const LEARNING_PATTERN = /\b(beginner(?:\s+to\s+(?:expert|advanced))?|from scratch|learning path|curriculum|syllabus|expert level|advanced level|structured course|course outline)\b|शुरुआती से विशेषज्ञ|शुरुआत से विशेषज्ञ|बुनियादी से उन्नत|शुरुआत से सीख|क्रमबद्ध अध्ययन|पाठ्यक्रम|सीखने का मार्ग/i;
const EVIDENCE_PATTERN = /\b(evidence.?based|literature review|systematic review|meta.?analysis|peer.?reviewed|research paper|scientific research|scientific evidence|primary sources?|credible sources?|reliable sources?|academic references?|bibliography|fact.?check|verify (?:the )?(?:claim|claims|facts|information)|source.?based report)\b|साक्ष्य.?आधारित|प्रमाण.?आधारित|शोधपत्र|शोध पत्र|अनुसंधान|साहित्य समीक्षा|व्यवस्थित समीक्षा|मेटा.?विश्लेषण|प्रामाणिक स्रोत|विश्वसनीय स्रोत|तथ्य.?जाँच|प्रमाणों? के आधार पर/i;

function freshUnique(values) {
  return [...new Set(values)];
}

/**
 * Resolves all profiles once so profile IDs and generated guidance cannot
 * drift apart. Limits apply only to local language/app profiles.
 */
export function resolveLocalCapabilityProfiles(prompt) {
  const value = String(prompt ?? "").trim();
  if (!value) {
    return {
      languageProfiles: [],
      appProfiles: [],
      progressiveLearning: false,
      evidenceBasedStudy: false,
      selectedProfiles: [],
      profiles: []
    };
  }

  const languageProfiles = LANGUAGE_PROFILES
    .filter(profile => profile.matches ? profile.matches(value) : profile.pattern.test(value))
    .slice(0, 3);
  const appProfiles = APP_PROFILES
    .filter(profile => profile.pattern.test(value))
    .slice(0, 2);
  const progressiveLearning = LEARNING_PATTERN.test(value);
  const evidenceBasedStudy = EVIDENCE_PATTERN.test(value);
  const selectedProfiles = freshUnique([
    ...languageProfiles.map(profile => profile.id),
    ...appProfiles.map(profile => profile.id),
    ...(progressiveLearning ? ["progressive_learning"] : []),
    ...(evidenceBasedStudy ? ["evidence_based_study"] : [])
  ]);

  const allProfiles = [
    ...languageProfiles,
    ...appProfiles,
    ...(progressiveLearning ? [{
      id: "progressive_learning",
      guide: "PROGRESSIVE LEARNING PATH: assess prerequisites and target; organize material into foundations, core concepts, applied intermediate work and advanced/expert topics; state measurable outcomes and prerequisites per stage; teach with worked examples, exercises, feedback and cumulative projects; include misconception checks and mastery criteria; adapt pace to demonstrated understanding; never claim mastery without assessment."
    }] : []),
    ...(evidenceBasedStudy ? [{
      id: "evidence_based_study",
      guide: "EVIDENCE-BASED STUDY: convert the topic into answerable questions; prioritize relevant primary evidence (official records, original datasets, standards, statutes or original studies) and high-quality systematic reviews/meta-analyses where appropriate; assess source authority, provenance, publication date, methods, sample size, controls, conflicts of interest and stated limitations; corroborate material claims with independent sources; distinguish established consensus, contested findings, interpretation, hypothesis and speculation; attach a citation to each material factual claim only when the source was actually retrieved or supplied; never invent citations or bibliographic details; explicitly label claims with insufficient evidence UNVERIFIED and state what evidence would resolve them."
    }] : [])
  ];
  const profiles = selectedProfiles
    .map(id => allProfiles.find(profile => profile.id === id))
    .filter(Boolean)
    .map(profile => ({ id: profile.id, guide: profile.guide }));

  return {
    languageProfiles: languageProfiles.map(profile => profile.id),
    appProfiles: appProfiles.map(profile => profile.id),
    progressiveLearning,
    evidenceBasedStudy,
    selectedProfiles: [...selectedProfiles],
    profiles
  };
}

export function selectLocalCapabilityProfiles(prompt) {
  return [...resolveLocalCapabilityProfiles(prompt).selectedProfiles];
}

export function buildLocalCapabilityGuides(prompt, resolved = resolveLocalCapabilityProfiles(prompt)) {
  const value = String(prompt ?? "").trim();
  if (!value) return [];

  const guides = Array.isArray(resolved?.profiles)
    ? resolved.profiles.map(profile => profile?.guide).filter(guide => typeof guide === "string" && guide.length > 0)
    : [
        ...resolved.languageProfiles
          .map(id => LANGUAGE_PROFILES.find(profile => profile.id === id)?.guide)
          .filter(Boolean),
        ...resolved.appProfiles
          .map(id => APP_PROFILES.find(profile => profile.id === id)?.guide)
          .filter(Boolean)
      ];

  if (!Array.isArray(resolved?.profiles)) {
    if (resolved.progressiveLearning) {
      guides.push("PROGRESSIVE LEARNING PATH: assess prerequisites and target; organize material into foundations, core concepts, applied intermediate work and advanced/expert topics; state measurable outcomes and prerequisites per stage; teach with worked examples, exercises, feedback and cumulative projects; include misconception checks and mastery criteria; adapt pace to demonstrated understanding; never claim mastery without assessment.");
    }
    if (resolved.evidenceBasedStudy) {
      guides.push("EVIDENCE-BASED STUDY: convert the topic into answerable questions; prioritize relevant primary evidence (official records, original datasets, standards, statutes or original studies) and high-quality systematic reviews/meta-analyses where appropriate; assess source authority, provenance, publication date, methods, sample size, controls, conflicts of interest and stated limitations; corroborate material claims with independent sources; distinguish established consensus, contested findings, interpretation, hypothesis and speculation; attach a citation to each material factual claim only when the source was actually retrieved or supplied; never invent citations or bibliographic details; explicitly label claims with insufficient evidence UNVERIFIED and state what evidence would resolve them.");
    }
  }

  return [...guides];
}
