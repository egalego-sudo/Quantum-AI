/**
 * Deterministic task framing for QUANTUM AI.
 * This selects verification checklists; it does not expose hidden chain-of-thought
 * or independently prove an answer correct.
 */
import { buildCapabilityInstructions } from "./capability-specialization.js";

const MODES = [
  {
    id: "root_cause",
    pattern: /root cause|root-cause|error message|runtime error|stack trace|debugging|debug|bug report|reproduction steps|failure analysis|त्रुटि संदेश|तकनीकी खराबी|मूल कारण|जड़ कारण|विफलता का कारण|समस्या का कारण/i,
    guide: "ROOT-CAUSE CHECK: define the observed symptom; separate symptom from cause; list plausible causes; rank by evidence; test the leading cause; propose a reversible fix; specify a regression check."
  },
  {
    id: "logic_verification",
    pattern: /(?:\blogic(?:al)?\s+(?:fallac(?:y|ies)|arguments?|proofs?|reasoning|validity|puzzles?|flaws?)\b|\bproof\s+(?:that|of\s+(?:the\s+)?(?:theorem|claim|statement|lemma|argument))\b|\bcircular\s+reasoning\b|\binvalid\s+argument\b|\bvalid\s+argument\b|\bcontradictory\s+(?:claims?|statements?|premises?)\b|\binconsisten(?:t|cy)\s+(?:claims?|statements?|premises?)\b|कुतर्क|तार्किक\s+(?:दोष|प्रमाण|विरोधाभास)|तर्क\s+में\s+(?:दोष|विरोधाभास)|सही\s+तर्क|गलत\s+तर्क)/i,
    guide: "LOGIC VERIFICATION: list the explicit premises and conclusion; test whether the conclusion follows; distinguish validity from truth of premises; look for hidden assumptions, equivocation, circular reasoning, counterexamples and contradictions; state what evidence would settle disputed premises."
  },
  {
    id: "pattern_analysis",
    pattern: /(?:\bpattern\s+(?:recognition|analysis)\b|\bpatterns?\s+(?:(?:and|&)\s+trends?|in\s+(?:data|images?|text))\b|\bpattern\s+और\s+trend\b|\bidentify\s+patterns?\b|\brecognize\s+patterns?\b|\btrend\s+analysis\b|\banomal(?:y|ies)\b|\brecurring\s+patterns?\b|\brecurring\s+structure\b|\brepeated\s+(?:patterns?|structure)\b|पैटर्न\s+(?:पहचान|विश्लेषण|और\s+रुझान)|रुझान\s+विश्लेषण|असामान्यता|दोहराव|आवर्ती\s+संरचना)/i,
    guide: "PATTERN ANALYSIS: define the observations and comparison baseline; identify repeated structure and exceptions; separate signal from noise; test sample size, selection effects, confounders and spurious correlation; report uncertainty and avoid causal claims from correlation alone."
  },
  {
    id: "cross_domain_synthesis",
    pattern: /interdisciplin|cross.?domain|combine.{0,30}(fields|subjects|disciplines)|different.{0,20}(fields|subjects)|बहुविषयक|अंतरविषयक|अलग.?अलग.{0,20}(विषय|क्षेत्र)|विषयों.{0,20}(जोड़|मिल)|ज्ञान.{0,20}(जोड़|एकीकृत)/i,
    guide: "CROSS-DOMAIN SYNTHESIS: map the concepts and variables shared by the fields; state each field's assumptions and units; distinguish a useful analogy from a proven equivalence; identify where evidence transfers and where domain boundaries prevent transfer."
  },
  {
    id: "creative_synthesis",
    pattern: /new idea|novel concept|innovation|innovate|alternative idea|brainstorm|नई अवधारणा|नए विचार|नया विचार|नवाचार|वैकल्पिक विचार|रचनात्मक समाधान/i,
    guide: "CREATIVE SYNTHESIS: generate materially different candidate ideas; state the mechanism and assumptions for each; compare feasibility, novelty, cost, risk and testability; prefer a small falsifiable prototype over unsupported claims of discovery."
  },
  {
    id: "decision",
    pattern: /decision|decide between|choose between|compare (?:(?:these|the) )?(?:(?:two|three|available) )?options|comparison of options|trade.?off|कौन सा विकल्प|किसे चुनूँ|विकल्पों की तुलना|निर्णय लेना|निर्णय में मदद/i,
    guide: "DECISION CHECK: state the goal and hard constraints; compare viable options on benefits, cost, risk, reversibility and evidence; identify trade-offs; recommend one option with conditions that would change the recommendation."
  },
  {
    id: "research",
    pattern: /research|literature review|research paper|peer.?reviewed|citation|bibliography|systematic review|meta.?analysis|शोध|अनुसंधान|साहित्य समीक्षा|शोधपत्र|संदर्भ सूची|स्रोतों सहित|प्रमाण-आधारित अध्ययन/i,
    guide: "RESEARCH CHECK: define the question and scope; distinguish primary research, reviews, metadata and tertiary sources; evaluate methods, date, sample and limitations; compare agreement/conflict; cite only supplied or actually retrieved sources; mark unsupported claims UNVERIFIED."
  },
  {
    id: "experiment",
    pattern: /(?:\bhypothes(?:is|es|e)\b|\bscientific\s+experiment\b|\blab(?:oratory)?\s+experiment\b|\bexperiment\s+(?:design|plan|protocol|results?)\b|\bexperimental\s+(?:study|design|method|setup)\b|\bconduct\s+(?:an?\s+)?experiment\b|\bsimulation\b|परिकल्पना|वैज्ञानिक\s+प्रयोग|प्रयोगशाला|प्रायोगिक|प्रयोग\s+(?:की\s+)?(?:योजना|डिजाइन|विधि)|परीक्षण\s*(?:योजना|डिजाइन)|सिमुलेशन)/i,
    guide: "EXPERIMENT CHECK: state a falsifiable hypothesis; define independent/dependent variables, controls, sample/data, procedure and metrics; identify confounders and safety limits; predefine what result supports or rejects the hypothesis."
  },
  {
    id: "software_engineering",
    pattern: /\b(code|coding|programming|software|api|backend|frontend|android|kotlin|python|javascript|typescript|java|rust|golang|sql|database|github|pull request|deploy|compile|csharp|php|swift|verilog|systemverilog|bash|html|css)\b|\bprogram\s+(?:in|to|that|for)\b|\bbuild\s+(?:a|an|the)?\s*(?:(?:web|mobile)\s+)?(?:app|project|package|library|tool|binary|docker\s+image|pipeline)\b|c\+\+|c#|\b(c|go)\s+(language|programming|code)\b|कोड|प्रोग्रामिंग|ऐप|एप्लीकेशन|सॉफ्टवेयर/i,
    guide: "SOFTWARE ENGINEERING CHECK: explicitly support Python, JavaScript/TypeScript, Java/Kotlin, C/C++, C#, Go, Rust, PHP, Swift, SQL, HTML/CSS, Verilog/SystemVerilog and Bash. Identify language/runtime version, target platform, inputs/outputs and dependencies. Inspect existing conventions before changing code; make the smallest maintainable implementation; handle invalid input, errors, resource bounds, security and complexity; add focused unit/integration/regression tests. For APIs/databases/auth/payments, define trust boundaries, validation, transactions and secret handling. For HDL, distinguish synthesizable RTL from testbench-only code and state clock/reset assumptions. Report exactly what was and was not run."
  },
  {
    id: "ai_engineering",
    pattern: /transformer model|neural network|tokenizer|pre.?training|fine.?tun(?:e|ing)|\bllm\b|foundation model|\brag\b|retrieval.?augmented|AI agent|agentic workflow|multimodal model|quantization|model inference|language model|एआई मॉडल|कृत्रिम बुद्धिमत्ता|मशीन लर्निंग मॉडल/i,
    guide: "AI ENGINEERING CHECK: distinguish prompt orchestration from trained model capability; define data provenance/licensing, architecture, compute budget and evaluation split; prevent train/test contamination; measure quality, latency, memory and safety; compare against a baseline; do not claim capability without benchmark evidence."
  },
  {
    id: "physics",
    pattern: /(?:\bphysics\b|\bquantum\s+mechanics\b|\bclassical\s+mechanics\b|\bfluid\s+mechanics\b|\bcelestial\s+mechanics\b|\bmechanics\s+of\s+(?:materials|motion|fluids)\b|\belectromagnet(?:ism|ic)\b|\bthermodynamic(?:s)?\b|\boptics\b|\bquantum\s+physics\b|\bquantum\s+computing\b|भौतिकी|भौतिक\s+विज्ञान|यांत्रिकी\s+(?:विज्ञान|का\s+सिद्धांत)|विद्युतचुंबकत्व|ऊष्मागतिकी|प्रकाशिकी|क्वांटम\s+यांत्रिकी|क्वांटम\s+भौतिकी|क्वांटम\s+कंप्यूटिंग)/i,
    guide: "PHYSICS CHECK: define the physical system, reference frame, initial/boundary conditions and SI units; identify the governing laws and their validity range; check dimensions, conservation laws, approximations and measurement uncertainty; distinguish model predictions from observations."
  },
  {
    id: "chemistry",
    pattern: /chemistry|chemical reaction|molecule|stoichiometr|chemical equilibrium|organic chemistry|रसायन विज्ञान|रसायनशास्त्र|रासायनिक अभिक्रिया|अणु|मोलरिटी|स्टॉइकियोमेट्री/i,
    guide: "CHEMISTRY CHECK: identify substances, formulae, phases and reaction conditions; balance equations and verify atom/charge conservation; check stoichiometry, concentration, temperature, pressure, kinetics and equilibrium as relevant; flag toxicity, reactivity and handling hazards."
  },
  {
    id: "biology",
    pattern: /(?:\bbiology\b|\bbiological\b|\bgenetic\s+(?:disorder|disease|mutation|inheritance|variation|testing|research)\b|\bgenetics\b|\bgenome\b|\bcell\s+biology\b|\becology\b|\bphotosynthesis\b|\bDNA\b|\bRNA\b|\benzymes?\b|\bmitosis\b|\bmeiosis\b|\bcell\s+division\b|\bprotein\s+synthesis\b|\bbiological\s+evolution\b|\bevolution\s+of\s+species\b|जीवविज्ञान|जीव\s+विज्ञान|आनुवंशिकी|आनुवंशिक\s+(?:विकार|रोग|उत्परिवर्तन)|जीनोम|डीएनए|आरएनए|प्रकाश\s+संश्लेषण|एंजाइम|कोशिका\s+विभाजन|समसूत्री|अर्धसूत्री|पारिस्थितिकी|प्रजातियों\s+का\s+विकास)/i,
    guide: "BIOLOGY CHECK: identify organism, biological level and environmental context; distinguish mechanism, correlation and evolutionary explanation; assess study design, sample size, controls, reproducibility and species limits; avoid extending population findings to an individual without evidence."
  },
  {
    id: "geography",
    pattern: /geography|geographic|geospatial|cartograph|climatology|भूगोल|मानचित्र|भौगोलिक|जलवायु विज्ञान|अक्षांश|देशांतर/i,
    guide: "GEOGRAPHY CHECK: specify place, scale, coordinate/reference system and time period; distinguish physical and human geography; verify map projections, spatial resolution, boundaries and data dates; account for regional variation and avoid treating local patterns as universal."
  },
  {
    id: "engineering",
    pattern: /(?:\bengineering\s+(?:design|analysis|project|principles|feasibility|requirements?)\b|\bmechanical\s+engineering\b|\belectrical\s+engineering\b|\bcivil\s+engineering\b|\bsystems\s+engineering\b|\bsoftware\s+engineering\b|\bengineering\s+calculations?\b|अभियांत्रिकी\s+(?:डिजाइन|विश्लेषण|परियोजना|व्यवहार्यता)|इंजीनियरिंग\s+(?:डिजाइन|विश्लेषण|परियोजना|व्यवहार्यता)|यांत्रिक\s+अभियांत्रिकी|विद्युत\s+अभियांत्रिकी|सिविल\s+इंजीनियरिंग)/i,
    guide: "ENGINEERING CHECK: define requirements, operating environment, interfaces and failure modes; compare designs against safety factors, reliability, maintainability, cost and constraints; state standards/version assumptions; use calculations, simulation and physical testing as distinct evidence levels."
  },
  {
    id: "history_archaeology",
    pattern: /(?:\bhistorical\s+(?:evidence|event|records?|sources?)\b|\bhistory\s+of\s+(?:science|technology|india|ancient\s+rome|ancient\s+egypt|computing|art|literature|civilization|civilisations?)\b|\barchaeolog(?:y|ical)\b|\bepigraph(?:y|ic)\b|\binscriptions?\b|\bchronolog(?:y|ical)\b|इतिहास\s+का\s+विश्लेषण|ऐतिहासिक\s+(?:साक्ष्य|घटना|अभिलेख)|पुरातत्व|अभिलेख|शिलालेख|कालक्रम)/i,
    guide: "HISTORY/ARCHAEOLOGY: separate contemporary primary sources, inscriptions/material evidence, later chronicles, oral tradition and modern interpretation; check provenance, dating method, stratigraphic context and chronology; identify contested interpretations and avoid projecting modern categories backwards."
  },
  {
    id: "philosophy_ethics",
    pattern: /philosoph(?:y|ical|er)|ethic(?:s|al)|epistemolog|metaphysic|moral theory|philosophical argument|दर्शनशास्त्र|दर्शन(?:शास्त्र)?|दार्शनिक विचार|नीतिशास्त्र|ज्ञानमीमांसा|तत्वमीमांसा/i,
    guide: "PHILOSOPHY/ETHICS: define the central concepts and question type; identify premises and normative assumptions; compare relevant schools fairly; present the strongest counterargument; distinguish conceptual analysis, empirical claim and value judgment."
  },
  {
    id: "law_finance_economics",
    pattern: /(?:\blegal\s+(?:advice|implications?|framework|and\s+financial)\b|\blawyer\b|\blawsuit\b|\blawful\b|\bstatute\b|\bregulations?\b|\bcourt\s+(?:ruling|judgment)\b|\bcontract(?:ual)?\s+(?:law|terms?|obligations?)\b|\btaxation\b|\bincome\s+tax\b|\btax\s+rate\b|\bfinance\b|\bfinancial\s+planning\b|\beconomics\b|\binvestment\b|\bstock\s+market\b|कानूनी\s+(?:सलाह|प्रभाव)|कानूनी\s+और\s+वित्तीय|वित्तीय\s+(?:नियम|विनियम|कानून)|अधिनियम|विनियमन|न्यायालय\s+का\s+फैसला|अनुबंध(?:ात्मक)?\s+कानून|कराधान|आयकर|कर\s+की\s+दर|वित्तीय\s+योजना|अर्थशास्त्र|निवेश|शेयर\s+बाजार)/i,
    guide: "LAW/FINANCE/ECONOMICS: state jurisdiction, date and assumptions; distinguish statute, regulation, judgment, policy and opinion; prefer primary official sources; explain uncertainty and material risks; do not present general information as individualized legal, tax or investment advice."
  },
  {
    id: "social_sciences",
    pattern: /psycholog|sociolog|social science|behavioral science|मनोविज्ञान|समाजशास्त्र|सामाजिक विज्ञान|व्यवहार विज्ञान/i,
    guide: "SOCIAL SCIENCES: identify the study design, population, sample and cultural context; distinguish correlation from causation; consider confounders, measurement bias and replication; avoid diagnosing individuals from general research."
  },
  {
    id: "language_literature",
    pattern: /(?:\blinguistic\b|\blanguage\s+science\b|\bliterature\b|\bliterary\b|\bgrammar\b|\btranslation\b|\btransliteration\b|\bwriting\s+system\b|\bscript\s+(?:writing|translation|transliteration)\b|भाषाविज्ञान|भाषा\s+विज्ञान|साहित्य|व्याकरण|अनुवाद|लिपि\s+(?:लेखन|अनुवाद))/i,
    guide: "LANGUAGE/LITERATURE: identify language, dialect, script, period and genre; distinguish literal translation from interpretation; note textual variants and transliteration choices; support historical language claims with dated primary evidence."
  },
  {
    id: "astronomy_space",
    pattern: /astronom|astrophysic|cosmolog|space science|celestial|खगोल|खगोलशास्त्र|खगोलभौतिकी|ब्रह्मांड विज्ञान|अंतरिक्ष विज्ञान|आकाशीय/i,
    guide: "ASTRONOMY/SPACE SCIENCE: state reference frame, scale, units and observational limits; separate measured observations from theoretical models; check orders of magnitude and uncertainty; distinguish established results from speculative cosmology."
  },
  {
    id: "mathematics",
    pattern: /mathematics|algebra|geometry|calculus|theorem|mathematical proof|probability|statistics|गणित|बीजगणित|ज्यामिति|कलन|प्रमेय|गणितीय प्रमाण|प्रायिकता|सांख्यिकी/i,
    guide: "MATHEMATICS: state definitions and assumptions; show a verifiable derivation; distinguish proof from numerical evidence or heuristic; check domains, edge cases, units and alternative solution paths."
  },
  {
    id: "computer_science",
    pattern: /(?:\bcomputer\s+science\b|\btime\s+complexity\b|\bspace\s+complexity\b|\bcomputational\s+complexity\b|\balgorithm(?:ic)?\s+complexity\b|\balgorithms?\b|\bdata\s+structures?\b|\boperating\s+systems?\b|\bdistributed\s+systems?\b|कंप्यूटर\s+विज्ञान|संगणक\s+विज्ञान|एल्गोरिदम|डेटा\s+संरचना|ऑपरेटिंग\s+सिस्टम|वितरित\s+प्रणाली|समय\s+जटिलता|स्थान\s+जटिलता)/i,
    guide: "COMPUTER SCIENCE: define the computational model and input constraints; analyze time/space complexity; state invariants and failure cases; consider concurrency, memory safety, security and version/platform assumptions."
  },
  {
    id: "education",
    pattern: /(?:\bteach\s+me\b|\bteaching\s+(?:guide|plan|material)\b|\blearning\s+path\b|\bstudy\s+guide\b|\blesson\s+plan\b|\btutorial\b|\bbeginner(?:'s)?\s+guide\b|\bfrom\s+beginner\s+to\s+(?:advanced|expert)\b|\b(?:learn|learning|teach|teaching|explain)\s+from\s+scratch\b|\bexplain\s+(?:the\s+)?(?:concept|basics|fundamentals|in\s+simple\s+terms)\b|समझाइए|समझाओ|मुझे\s+सिखाइए|सीखने\s+का\s+मार्ग|पढ़ाई\s+की\s+योजना|पाठ\s+योजना|शुरुआत\s+से\s+(?:सीखना|समझाओ|समझाइए))/i,
    guide: "EDUCATION CHECK: identify the learner's starting level; define terms; explain from foundations to the requested depth; use a worked example and a misconception check; distinguish established knowledge from simplified analogy."
  },
  {
    id: "scientific_analysis",
    pattern: /\bscience\b|\bscientific method\b|\bscientific analysis\b|\bscientific explanation\b|वैज्ञानिक पद्धति|वैज्ञानिक विश्लेषण|विज्ञान का सिद्धांत|वैज्ञानिक आधार|वैज्ञानिक|(?<![\p{L}\p{N}_])विज्ञान(?![\p{L}\p{N}_])/iu,
    guide: "SCIENTIFIC CHECK: define quantities and units; state assumptions and applicable domain; check dimensions, boundary cases and uncertainty; distinguish observation, model, interpretation and hypothesis; do not overstate causality."
  }
];

export function extractCurrentUserRequest(prompt) {
  const value = String(prompt || "");
  const prefix = "[CURRENT USER REQUEST]\n";
  if (!value.startsWith(prefix)) return value.trim();
  let request = value.slice(prefix.length);
  const boundaries = [
    request.indexOf("\n\n[QUANTUM AI CONTEXT INTELLIGENCE"),
    request.indexOf("\n\n[QUANTUM AI ADVANCED REASONING ARCHITECTURE")
  ].filter(index => index >= 0);
  if (boundaries.length) request = request.slice(0, Math.min(...boundaries));
  return request.trim();
}

const SCIENTIFIC_DOMAIN_MODES = new Set([
  "physics", "chemistry", "biology", "mathematics", "astronomy_space"
]);

function getSelectedModes(prompt) {
  const request = extractCurrentUserRequest(prompt);
  if (!request) return [];
  const matched = MODES.filter(mode => mode.id !== "scientific_analysis" && mode.pattern.test(request));
  const hasSpecificScientificDomain = matched.some(mode => SCIENTIFIC_DOMAIN_MODES.has(mode.id));
  if (!hasSpecificScientificDomain && MODES.find(mode => mode.id === "scientific_analysis")?.pattern.test(request)) {
    matched.push(MODES.find(mode => mode.id === "scientific_analysis"));
  }
  return matched.slice(0, 20);
}

export function selectReasoningModes(prompt) {
  return getSelectedModes(prompt).map(mode => mode.id);
}

export function buildReasoningInstructions(prompt) {
  const request = extractCurrentUserRequest(prompt);
  if (!request) return "";
  const selected = getSelectedModes(request);
  const guides = selected.map(mode => mode.guide);
  if (!guides.length) {
    guides.push("GENERAL ANALYSIS CHECK: identify the actual question, constraints and unknowns; separate facts, assumptions and inference; address each requested part; check for contradictions and edge cases; state limitations.");
  }
  return [
    "[TASK-SPECIFIC QUALITY CHECKLIST — use silently; do not reveal private chain-of-thought]",
    "UNIVERSAL REASONING WORKFLOW: identify the goal, constraints and every sub-question; decompose complex work into testable parts; distinguish verified facts, assumptions, estimates, hypotheses and unknowns; separate symptoms from root causes; compare plausible explanations and alternatives; inspect premises, contradictions, counterexamples and edge cases; design research or falsifiable tests when evidence is missing; verify calculations, units and examples; give ordered steps, risks and success criteria; audit the answer for omissions, prior-response errors and limitations.",
    ...guides,
    buildCapabilityInstructions(request),
    "FINAL SELF-CHECK: answer the user's actual request; do not invent facts, sources, tool use or test results. Give a concise rationale, evidence, uncertainty and limitations—not hidden internal reasoning."
  ].filter(Boolean).join("\n");
}
