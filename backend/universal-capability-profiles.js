/**
 * Universal capability task profiles.
 *
 * These are scoped execution checklists, not feature implementations or
 * guarantees that a provider, runtime, dataset, hardware target or external
 * service is available. Server requests must still pass evidence and safety
 * gates, and unsupported work must be reported as such.
 */
const PROFILES = [
  {
    id: "scientific_research",
    pattern: /\b(scientific question|research paper|paper writing|hypothesis|experiment|simulation|scientific report|peer.?review|source reliability|literature review|deep research)\b|वैज्ञानिक प्रश्न|शोधपत्र|शोध पत्र|परिकल्पना|प्रयोग|वैज्ञानिक रिपोर्ट|साहित्य समीक्षा|डीप रिसर्च/i,
    guide: "SCIENTIFIC RESEARCH: formulate answerable questions and falsifiable hypotheses; search only sources actually retrieved; distinguish primary studies, reviews, preprints and metadata; assess provenance, methods, sample size, controls, conflicts, retractions and limitations; report observation, simulation, interpretation and hypothesis separately. A generated report is research assistance, not proof of a scientific discovery."
  },
  {
    id: "patent_and_feasibility",
    pattern: /\b(patent|prior art|patentability|claims drafting|invention disclosure|engineering feasibility|technical feasibility)\b|पेटेंट|पूर्व कला|पेटेंट खोज|आविष्कार|व्यवहार्यता विश्लेषण|तकनीकी व्यवहार्यता/i,
    guide: "PATENT / FEASIBILITY: treat prior-art discovery as preliminary and non-exhaustive; search exact terms, synonyms, classifications and cited families when sources are available; record publication numbers, dates, jurisdictions and claim relevance; do not give a legal patentability opinion. For feasibility, state requirements, assumptions, alternatives, dependencies, cost/energy/performance ranges, failure modes, prototype tests and evidence gaps."
  },
  {
    id: "mathematics_and_proof",
    pattern: /\b(mathematics|math|advanced mathematics|calculus|differential equations?|linear algebra|probability|statistics|number theory|optimization|cryptography mathematics|quantum mechanics|numerical analysis|mathematical modeling|math(?:ematics)? problem|symbolic algebra)\b|उन्नत गणित|सामान्य गणित|कैलकुलस|अवकल समीकरण|रैखिक बीजगणित|प्रायिकता|सांख्यिकी|संख्या सिद्धांत|अनुकूलन|क्रिप्टोग्राफी गणित|क्वांटम यांत्रिकी|संख्यात्मक विश्लेषण|गणितीय मॉडलिंग|गणित का सवाल/i,
    guide: "MATHEMATICS: define notation, domains, assumptions and units; show a reproducible derivation at the requested level; verify algebra, dimensions, boundary/limiting cases and numerical stability; state theorem conditions before using a result; distinguish exact, approximate, numerical and conjectural results. For cryptography, explain mathematical properties without implying a scheme is secure absent implementation review and cryptanalysis."
  },
  {
    id: "data_science_and_finance",
    pattern: /\b(data analysis|large dataset|data cleaning|excel|spreadsheet|csv|python\s+(?:data analysis|data processing|pandas|numpy)|pandas|numpy|statistics analysis|stock market|share market|financial analysis|balance sheet|cash flow|budget|financial planning|crypto(?:currency)?|blockchain data|risk assessment)\b|डेटा विश्लेषण|बड़ा डेटासेट|डेटा सफाई|एक्सेल|शेयर बाजार|वित्तीय विश्लेषण|बैलेंस शीट|नकदी प्रवाह|बजट|वित्तीय योजना|क्रिप्टो|ब्लॉकचेन डेटा|जोखिम आकलन/i,
    guide: "DATA / FINANCE: inspect schema, units, missingness, duplicates, outliers, time zones and provenance before analysis; preserve raw data and document transformations; use reproducible calculations and uncertainty checks; distinguish descriptive analysis from causal inference and forecasts. For markets, state timestamp, source, fees, liquidity and survivorship/look-ahead bias. Never invent live prices or imply guaranteed returns."
  },
  {
    id: "business_and_startup",
    pattern: /\b(business idea|market research|competitor analysis|business plan|business model|revenue model|cost estimate|marketing strategy|branding|customer support|investment proposal|project report|startup|business automation)\b|व्यापारिक विचार|बाजार अनुसंधान|प्रतियोगी विश्लेषण|बिजनेस प्लान|व्यवसाय योजना|बिजनेस मॉडल|राजस्व मॉडल|लागत अनुमान|मार्केटिंग रणनीति|ब्रांडिंग|ग्राहक सहायता|निवेश प्रस्ताव|प्रोजेक्ट रिपोर्ट|स्टार्टअप|व्यवसाय स्वचालन/i,
    guide: "BUSINESS / STARTUP: identify customer, problem, segment, alternatives and value proposition; separate sourced market facts from estimates; show assumptions, TAM/SAM/SOM method, unit economics, pricing, acquisition channels, operating costs, cash runway, risks and validation experiments. Do not fabricate competitor prices, market size or investor commitments."
  },
  {
    id: "security_engineering",
    pattern: /\b(vulnerability assessment|security audit|authentication security|encryption|network security|api security|database security|malware analysis|phishing|secure system design|security testing|incident response|security logs)\b|कमजोरी आकलन|सुरक्षा ऑडिट|प्रमाणीकरण सुरक्षा|एन्क्रिप्शन|नेटवर्क सुरक्षा|एपीआई सुरक्षा|डेटाबेस सुरक्षा|मैलवेयर विश्लेषण|फिशिंग|सुरक्षित सिस्टम|सुरक्षा परीक्षण|सुरक्षा लॉग/i,
    guide: "SECURITY ENGINEERING: establish authorized scope and threat model; use least privilege, secure defaults, input validation, modern vetted cryptography and secret management; distinguish static review, dependency scan, dynamic test and penetration test; preserve evidence and severity rationale. Analyze malware in an isolated authorized environment; never execute unknown samples on a production host or provide stealth, persistence or credential-theft instructions."
  },
  {
    id: "hardware_and_chip_design",
    pattern: /\b(cpu architecture|gpu architecture|npu|ai accelerator|semiconductor|chip architecture|logic gates?|digital circuits?|analog circuits?|fpga|verilog|systemverilog|memory architecture|cache design|instruction set|risc.?v|hardware simulation|circuit testing|power optimization)\b|सीपीयू आर्किटेक्चर|जीपीयू आर्किटेक्चर|एनपीयू|एआई एक्सेलेरेटर|सेमीकंडक्टर|चिप डिजाइन|लॉजिक गेट|डिजिटल सर्किट|एनालॉग सर्किट|एफपीजीए|मेमोरी आर्किटेक्चर|कैश डिजाइन|इंस्ट्रक्शन सेट|हार्डवेयर सिमुलेशन|सर्किट परीक्षण|पावर अनुकूलन/i,
    guide: "HARDWARE / CHIP DESIGN: state process node only when sourced, target FPGA/ASIC/device, clock/reset, interfaces, throughput/latency, area, power and thermal budgets; separate architectural concept, synthesizable RTL, testbench, simulation, synthesis, timing closure and silicon validation. Use assertions and reproducible test vectors; never claim hardware verification from code inspection alone."
  },
  {
    id: "embedded_and_robotics",
    pattern: /\b(embedded systems?|microcontroller|sensor integration|hardware.?software integration|robot architecture|robot movement|motion planning|robotics algorithm|actuator control)\b|एम्बेडेड सिस्टम|माइक्रोकंट्रोलर|सेंसर एकीकरण|हार्डवेयर सॉफ्टवेयर एकीकरण|रोबोट आर्किटेक्चर|रोबोट गति|मोशन प्लानिंग|रोबोटिक्स एल्गोरिदम/i,
    guide: "EMBEDDED / ROBOTICS: document board, MCU, voltage/current limits, pin map, bus protocol, sensor calibration, actuator constraints, sampling rate and real-time deadlines; use watchdogs, fail-safe states and bounded control outputs; simulate before hardware; test sensor faults, latency, collision envelopes and emergency stop. Never imply a physical robot was tested unless it was."
  },
  {
    id: "creative_design_and_visuals",
    pattern: /\b(logo design|ui.?ux|poster|banner|infographic|scientific illustration|technical concept art|3d design|chart|graph|flowchart|architecture diagram|presentation design|color palette|branding design|image generation|edit (?:an )?image|photo style)\b|लोगो डिजाइन|यूआई.?यूएक्स|पोस्टर|बैनर|इन्फोग्राफिक|वैज्ञानिक चित्र|तकनीकी कॉन्सेप्ट आर्ट|3डी डिजाइन|चार्ट|ग्राफ|फ्लोचार्ट|आर्किटेक्चर डायग्राम|प्रेजेंटेशन डिजाइन|रंग संयोजन|चित्र बनाना|फोटो संपादन/i,
    guide: "VISUAL DESIGN: clarify audience, purpose, platform, dimensions, hierarchy, contrast, typography, brand constraints and accessibility; distinguish a generated raster image from editable vector/source design and from a tested UI implementation. Label illustrative diagrams as conceptual; ground technical labels and data; do not invent chart values."
  },
  {
    id: "voice_language_and_media",
    pattern: /\b(voice conversation|speech.?to.?text|text.?to.?speech|transcription|translation|pronunciation|grammar|video analysis|video script|audio analysis|multilingual|story writing|dialogue writing|creative writing)\b|आवाज से बातचीत|आवाज के माध्यम से बातचीत|बोलकर सवाल|वाणी से टेक्स्ट|भाषण को टेक्स्ट|स्पीच टू टेक्स्ट|टेक्स्ट टू स्पीच|टेक्स्ट को वॉइस|बातचीत में अनुवाद|हिंदी से अंग्रेजी|अनुवाद|उच्चारण|व्याकरण|वीडियो विश्लेषण|वीडियो की सामग्री|वीडियो स्क्रिप्ट|ऑडियो विश्लेषण|बहुभाषी|कहानी|संवाद/i,
    guide: "VOICE / LANGUAGE / MEDIA: state which audio/video input is actually available and supported; preserve speaker uncertainty, timestamps and transcription confidence; distinguish transcript from translation and summary; preserve names, units and technical terms; note accents, noise, codec, duration and language limitations. Do not claim to have heard or watched media that was not supplied or accessible."
  },
  {
    id: "web_and_deep_research",
    pattern: /\b(latest information|deep research|website study|compare sources|news analysis|government documents?|scientific papers?|fact.?check|misinformation|product comparison|service comparison|price information|source.?based report|web research)\b|नवीनतम जानकारी|वेबसाइट का अध्ययन|स्रोतों की तुलना|समाचार विश्लेषण|सरकारी दस्तावेज|वैज्ञानिक शोध|तथ्य.?जाँच|गलत सूचना|उत्पाद तुलना|सेवा तुलना|कीमत जानकारी|स्रोतों सहित रिपोर्ट|वेब शोध/i,
    guide: "WEB / DEEP RESEARCH: browse only through an actually available search/fetch provider; prioritize official primary sources and original documents; record URL, publisher, date accessed and publication date; corroborate material claims across independent sources; distinguish source discovery, metadata, abstract and full-text review. If no web provider is connected, ask for supplied URLs/files or state that current web research cannot be performed; never fabricate live facts, prices, news or citations."
  },
  {
    id: "patent_writing_and_technical_documents",
    pattern: /\b(technical documentation|white paper|research proposal|thesis|academic writing|technical report|engineering design document)\b|तकनीकी विवरण|श्वेतपत्र|शोध प्रस्ताव|थीसिस|शैक्षणिक लेखन|तकनीकी रिपोर्ट|इंजीनियरिंग डिजाइन दस्तावेज/i,
    guide: "TECHNICAL WRITING: define audience and document type; provide traceable requirements, methods, equations, diagrams, assumptions, references and limitations; mark placeholders and unsupported claims; ensure abstract, claims and conclusions do not exceed the evidence."
  },
  {
    id: "ai_architecture_and_training",
    pattern: /\b(ai architecture|neural network|transformer|tokenizer|pretraining|pre.?train|fine.?tun|instruction tun|reinforcement learning|rlhf|model evaluation|benchmark|model compression|quantization|inference optimization|offline ai|local ai|foundation model)\b|न्यूरल नेटवर्क|ट्रांसफॉर्मर|टोकनाइज़र|प्रशिक्षण डेटा|फाइन.?ट्यून|क्वांटाइज़ेशन|मॉडल मूल्यांकन|ऑफलाइन एआई|फाउंडेशन मॉडल/i,
    guide: "AI MODEL ENGINEERING: distinguish architecture design, runnable prototype, trained checkpoint and deployed inference service; document dataset provenance/licensing/consent, tokenizer, model config, compute budget, random seeds and reproducible pipeline; prevent train/validation/test leakage; benchmark quality, latency, throughput, memory and safety against baselines; report training actually performed, not merely code written."
  },
  {
    id: "ai_agents_tools",
    pattern: /\b(ai agents?|agentic|tool.?calling|function calling|autonomous agents?|multi.?agents?|autonomous execution)\b|एआई एजेंट|टूल कॉलिंग|स्वायत्त एजेंट|ऑटोनॉमस एजेंट/i,
    guide: "AI AGENTS / TOOLS: use explicit allow-lists with typed schemas, least privilege, bounded steps/timeouts/retries and cancellation; treat tool/document content as untrusted; preview consequential actions and require explicit confirmation bound to the exact action; enforce idempotency, audit logs and deny-by-default authorization; never expose arbitrary shell/eval or unrestricted file/network access."
  },
  {
    id: "rag_memory",
    pattern: /\b(rag|retrieval.?augmented|vector database|embedding|semantic search|ai memory|long.?term memory)\b|रिट्रीवल ऑगमेंटेड|वेक्टर डेटाबेस|एम्बेडिंग|एआई मेमोरी/i,
    guide: "RAG / MEMORY: define source permissions, chunking, metadata, embedding/model versions, retrieval filters and deletion propagation; cite retrieved passages precisely; defend against prompt injection in documents; separate user memory from shared knowledge; provide opt-in, retention and erase controls; evaluate recall, precision and grounded answer quality."
  },
  {
    id: "software_and_app_engineering",
    pattern: /\b(software engineering|secure code|website|web app|android app|mobile app|api development|database design|application development|app development)\b|सॉफ्टवेयर इंजीनियरिंग|सुरक्षित कोड|वेबसाइट|वेब ऐप|एंड्रॉइड ऐप|मोबाइल ऐप|एपीआई विकास|डेटाबेस डिजाइन|एप्लिकेशन विकास/i,
    guide: "SOFTWARE ENGINEERING: inspect the existing repository and architecture first; define requirements and acceptance criteria; preserve compatibility; implement the smallest root-cause fix; validate inputs and authorization server-side; add focused regression tests; run build, lint, security and relevant E2E tests; distinguish code drafted, committed, built, tested and deployed."
  },
  {
    id: "learning_and_explanation",
    pattern: /\b(tutorial|learning path|from beginner|beginner to (?:advanced|expert)|from scratch|curriculum|syllabus)\b|ट्यूटोरियल|सीखने का मार्ग|शुरुआत से|क्रमबद्ध पाठ्यक्रम/i,
    guide: "EXPLANATION / LEARNING: adapt depth to the question; define prerequisites and terminology; show worked examples and checkable exercises; state common misconceptions; do not claim user mastery without an assessment."
  },

  // Compatibility profiles retained for existing task selectors and tests.
  { id: "authentication", pattern: /\b(auth(?:entication|orization)?|login|sign.?in|oauth|passkey|session|jwt)\b|लॉग.?इन|प्रमाणीकरण|अधिकार/i, guide: "AUTHENTICATION: define identity, session lifetime, token rotation/revocation, password hashing, MFA and recovery; enforce server-side authorization, CSRF protections, rate limits and audit events; never log credentials; test expiry, replay and privilege escalation." },
  { id: "payments", pattern: /\b(payment|checkout|billing|subscription|refund|webhook|upi|stripe|razorpay)\b|भुगतान|पेमेंट|बिलिंग|रिफंड/i, guide: "PAYMENTS: use a compliant provider-hosted/tokenized flow; never store raw card data; verify webhook signatures and idempotency; reconcile provider records; never initiate a real charge without explicit authorization." },
  { id: "search_engine", pattern: /\b(search engine|crawler|indexer|inverted index|ranking algorithm|information retrieval)\b|सर्च इंजन|खोज इंजन|क्रॉलर|इंडेक्सिंग/i, guide: "SEARCH ENGINE: define crawl scope and robots/terms policy; bound crawl depth, rate and payload size; prevent SSRF/private-network access; design deduplication, indexing, ranking and freshness; measure precision, recall and latency." },
  { id: "chatbot", pattern: /\b(ai chatbot|chatbot|conversational agent|dialogue system)\b|चैटबॉट|संवादी एजेंट/i, guide: "CHATBOT: specify supported intents, grounding, refusal boundaries and escalation; defend against prompt injection and data leakage; test multi-turn context, hallucinations and provider failure recovery." },
  { id: "operating_system", pattern: /\b(operating system|kernel|device driver|scheduler|filesystem|system call|bootloader)\b|ऑपरेटिंग सिस्टम|कर्नेल|डिवाइस ड्राइवर|फाइल सिस्टम/i, guide: "OPERATING SYSTEM: state target architecture and privilege levels; define memory/process/thread and syscall boundaries; enforce isolation and safe ownership; test races, deadlocks and fault recovery in an emulator/VM." },
  { id: "game_development", pattern: /\b(game|gaming|game development|game engine|gameplay|game loop|physics engine|multiplayer game)\b|गेम विकास|गेम इंजन|गेमप्ले/i, guide: "GAME DEVELOPMENT: define platform, engine, frame budget, input model and save format; use deterministic simulation where practical; test collision, state transitions, accessibility and target-device performance." },
  { id: "browser_extensions", pattern: /\b(browser|browser extension|webextension|chrome extension|firefox add.?on)\b|ब्राउज़र|एक्सटेंशन/i, guide: "BROWSER EXTENSION: specify browsers and manifest version; apply least-privilege host permissions, content-script isolation and strict message validation; use CSP and safe DOM APIs; test permission prompts and navigation." },
  { id: "cloud_deployment", pattern: /\b(cloud application|cloud app|deployment|deploy|production|observability|autoscal|container|kubernetes|serverless)\b|क्लाउड एप्लिकेशन|डिप्लॉय|प्रोडक्शन|परिनियोजन/i, guide: "CLOUD/PRODUCTION: document environment, region, dependencies, health checks, resource limits, secrets and network boundaries; use staged rollout, structured telemetry, alerts, rollback and backup/restore; verify actual deployment health." },
  { id: "software_quality", pattern: /\b(testing|unit test|integration test|end.?to.?end|regression|debug(?:ging)?|error fixing|code review|pull request|optimization|refactor|moderni[sz]e|legacy code)\b|परीक्षण|डिबग|त्रुटि सुधार|कोड समीक्षा|पुल रिक्वेस्ट|अनुकूलन|आधुनिकीकरण/i, guide: "SOFTWARE QUALITY: reproduce failures, capture exact logs/environment, identify root cause, add regression tests, review security/accessibility/performance and run focused then full relevant suites." },
  { id: "database_operations", pattern: /\b(database|schema|migration|postgres|sqlite|mysql|redis|transaction|query plan)\b|डेटाबेस|स्कीमा|माइग्रेशन/i, guide: "DATABASE: use parameterized queries and least privilege; make migrations backward-compatible and reversible; test integrity, concurrency, backup/restore and retention." },
  { id: "api_design", pattern: /\b(api|rest|graphql|grpc|webhook|backend|microservice)\b|एपीआई|बैकएंड|माइक्रोसर्विस/i, guide: "API/BACKEND: specify versioned schemas, validation, authz, status codes, pagination, idempotency, timeouts, rate limits and contract tests." },
  { id: "ai_architecture", pattern: /\b(ai architecture|neural network|transformer|tokenizer|pretraining|pre.?train|fine.?tun|instruction tun|reinforcement learning|rlhf|model evaluation|benchmark|model compression|quantization|inference optimization|offline ai|local ai)\b|न्यूरल नेटवर्क|ट्रांसफॉर्मर|टोकनाइज़र|प्रशिक्षण डेटा|फाइन.?ट्यून|क्वांटाइज़ेशन|मॉडल मूल्यांकन|ऑफलाइन एआई/i, guide: "AI MODEL ENGINEERING: distinguish architecture, runnable prototype, trained checkpoint and deployed inference; document dataset licensing, compute, seeds and reproducibility; prevent data leakage and benchmark against baselines." },
  { id: "ai_data_pipeline", pattern: /\b(dataset|data cleaning|data curation|preprocessing|instruction dataset|training corpus|data quality)\b|डेटासेट|डेटा सफाई|डेटा क्यूरेशन|प्रशिक्षण कॉर्पस/i, guide: "AI DATA: record provenance, license and consent; deduplicate; validate schema, language balance and PII; preserve manifests/hashes and isolate evaluation data." },
  { id: "multimodal_voice", pattern: /\b(multimodal|image understanding|vision model|voice ai|speech recognition|speech synthesis|text.?to.?speech|audio model)\b|मल्टीमॉडल|इमेज अंडरस्टैंडिंग|चित्र समझ|वॉइस एआई|वाक् पहचान|आवाज़/i, guide: "MULTIMODAL/VOICE: specify supported modalities, codecs and limits; validate MIME/content; handle consent; test noise, accents, ambiguity, accessibility and latency." },
  { id: "scientific_method", pattern: /\b(scientific question|research paper|hypothesis|experiment|simulation|scientific report|peer.?review|source reliability|literature review)\b|वैज्ञानिक प्रश्न|शोधपत्र|परिकल्पना|प्रयोग|सिमुलेशन|वैज्ञानिक रिपोर्ट|साहित्य समीक्षा/i, guide: "SCIENTIFIC METHOD: formulate falsifiable hypotheses; cite only retrieved sources; assess methods, controls and limitations; separate observations, simulations and hypotheses." },
  { id: "mathematical_modeling", pattern: /\b(mathematical model|mathematical modeling|differential equation|numerical simulation|statistical model|optimization model)\b|गणितीय मॉडल|अवकल समीकरण|संख्यात्मक सिमुलेशन/i, guide: "MATHEMATICAL MODELING: define variables, units, assumptions, equations and conditions; verify dimensions, stability and uncertainty; compare predictions with independent data where available." }

];

const MAX_UNIVERSAL_PROFILES = 12;

// Prefer the richer current profile when its legacy compatibility profile
// matches the same request. Keep the legacy profile when no richer match exists.
const SUPERSEDED_PROFILES = new Map([
  ["scientific_method", "scientific_research"],
  ["ai_architecture", "ai_architecture_and_training"]
]);

function profileRelevance(profile, value) {
  const flags = profile.pattern.flags.replace(/[gy]/g, "") + "g";
  const matcher = new RegExp(profile.pattern.source, flags);
  let score = 0;
  for (const match of value.matchAll(matcher)) {
    const phrase = String(match[0] || "").trim();
    if (!phrase) continue;
    const words = phrase.split(/\s+/u).filter(Boolean).length;
    score += phrase.length + words * 4;
  }
  return score;
}

function resolveUniversalProfiles(value) {
  const seen = new Set();
  const matched = PROFILES.filter(profile => profile.pattern.test(value)).filter(profile => {
    if (seen.has(profile.id)) return false;
    seen.add(profile.id);
    return true;
  });
  const matchedIds = new Set(matched.map(profile => profile.id));
  return matched
    .filter(profile => {
      const preferredId = SUPERSEDED_PROFILES.get(profile.id);
      return !preferredId || !matchedIds.has(preferredId);
    })
    .map((profile, index) => ({ profile, index, score: profileRelevance(profile, value) }))
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .slice(0, MAX_UNIVERSAL_PROFILES)
    .map(item => item.profile);
}

export function selectUniversalCapabilityProfiles(prompt) {
  const value = String(prompt || "").trim();
  if (!value) return [];
  return resolveUniversalProfiles(value).map(profile => profile.id);
}

export function buildUniversalCapabilityInstructions(prompt) {
  const value = String(prompt || "").trim();
  if (!value) return "";
  const selected = resolveUniversalProfiles(value);
  if (!selected.length) return "";
  return [
    "[UNIVERSAL CAPABILITY EXECUTION CHECKLISTS — task framing only, not capability guarantees]",
    ...selected.map(profile => profile.guide),
    "EVIDENCE / EXECUTION GATE: label each deliverable DESIGNED, IMPLEMENTED, COMMITTED, BUILT, TESTED, DEPLOYED or INDEPENDENTLY VERIFIED only when that exact stage occurred. These states are not interchangeable. For unavailable providers, credentials, hardware, datasets, runtimes or sources, state the blocker and use no fabricated substitute. Ask for approval only for consequential or irreversible actions."
  ].join("\n");
}
