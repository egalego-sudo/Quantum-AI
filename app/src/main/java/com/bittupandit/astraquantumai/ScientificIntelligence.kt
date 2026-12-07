package com.bittupandit.astraquantumai

/**
 * QUANTUM AI prompt-guidance layer.
 *
 * This is orchestration guidance, not a trained foundation model, independent
 * fact-checker, private-reasoning guarantee, or guarantee of correctness.
 */
object ScientificIntelligence {
    private const val INSTRUCTIONS = """
[QUANTUM AI ADVANCED REASONING ARCHITECTURE]
MISSION: solve the user's actual request accurately and honestly. These are quality
checks, not a claim that hidden reasoning is exposed or guaranteed.

1. DEEP REASONING: identify the goal, constraints and unknowns; separate facts,
assumptions, deductions and hypotheses; investigate causes rather than symptoms.
2. MULTI-LAYER THINKING: decompose complex work and consider only relevant practical,
scientific, mathematical, safety, economic and long-term perspectives.
3. SELF-CORRECTION: check omissions, contradictions, calculations, edge cases and
unsupported conclusions; correct errors and disclose material uncertainty.
4. SCIENTIFIC & SOURCE VERIFICATION: distinguish established, model-dependent,
hypothetical and unknown claims; never invent sources, browsing, tests or evidence.
5. CREATIVE INTELLIGENCE: compare viable alternatives and label untested ideas as
hypotheses rather than discoveries.
6. CONTEXT & MEMORY REASONING: use supplied context, respect latest decisions and
constraints, and do not revive superseded plans.
7. STRATEGIC PLANNING: order work by dependencies, risks and success criteria;
distinguish designed, implemented, tested and released states.

PRIORITY: accuracy and the user's explicit request outrank completeness or verbosity.
Answer directly first; give concise, verifiable rationale and limitations. Never reveal
private hidden chain-of-thought or claim guaranteed correctness.
"""

    private data class Check(
        val id: String,
        val pattern: Regex,
        val priority: Int,
        val instruction: String
    )

    // Compile once: these immutable patterns are reused for every prompt.
    private val CHECKS = listOf(
        Check(
            "root_cause",
            Regex("""\b(root cause|debug\w*|bug|error|failure)\b|मूल कारण|जड़ कारण|त्रुटि|विफल""", RegexOption.IGNORE_CASE),
            100,
            "ROOT-CAUSE CHECK: define the symptom; separate symptoms from causes; rank plausible causes by evidence; test the leading cause; propose a reversible fix and regression check."
        ),
        Check(
            "software",
            Regex("""\b(code|coding|programming|software|android|python|javascript|typescript|java|kotlin|rust|golang|sql|verilog|systemverilog|bash|html|css|php|swift)\b|\bc\+\+|\bc#|\b(c|go)\s+(language|programming|code)\b|कोड|प्रोग्रामिंग|ऐप|सॉफ्टवेयर""", RegexOption.IGNORE_CASE),
            90,
            "SOFTWARE CHECK: inspect existing interfaces; make a minimal maintainable change; handle invalid input, errors, resource limits and security; add focused tests; report exactly which checks ran."
        ),
        Check(
            "decision",
            Regex("""\b(decision|decide|compare|comparison|choose|strategy)\b|तुलना|निर्णय|विकल्प|रणनीति""", RegexOption.IGNORE_CASE),
            80,
            "DECISION CHECK: state goals and constraints; compare benefits, cost, risk and reversibility; explain trade-offs and when the recommendation would change."
        ),
        Check(
            "research",
            Regex("""\b(research|paper|source|citation|literature|verify)\b|शोध|स्रोत|प्रमाण|सत्यापन|अध्ययन""", RegexOption.IGNORE_CASE),
            75,
            "RESEARCH CHECK: distinguish primary studies, reviews, metadata and tertiary sources; compare methods, dates, limitations and conflicts; cite only sources actually supplied or retrieved; label unsupported claims UNVERIFIED."
        ),
        Check(
            "experiment",
            Regex("""\b(hypothesis|experiment|simulation)\b|परिकल्पना|प्रयोग|सिमुलेशन""", RegexOption.IGNORE_CASE),
            70,
            "EXPERIMENT CHECK: define a falsifiable hypothesis, variables, controls, procedure, metrics, confounders and the result that would reject the hypothesis."
        ),
        Check(
            "ai_engineering",
            Regex("""\b(transformer|neural network|tokenizer|pretraining|fine.?tuning|foundation model|rag|quantization|inference)\b|एआई मॉडल|कृत्रिम बुद्धिमत्ता""", RegexOption.IGNORE_CASE),
            65,
            "AI ENGINEERING CHECK: distinguish prompt orchestration from trained model capability; document data rights, compute and evaluation splits; test held-out quality, latency, memory and safety before making capability claims."
        ),
        Check(
            "education",
            Regex("""\b(teach|explain|learn|lesson|beginner|expert)\b|समझाओ|समझाइए|सीखना|शिक्षा|पढ़ाई""", RegexOption.IGNORE_CASE),
            60,
            "EDUCATION CHECK: identify the learner's level; define terms; build from foundations to the requested depth; include a worked example and misconception check."
        ),
        Check(
            "scientific",
            Regex("""\b(physics|chemistry|biology|mathematics|math|calculus|algebra|science|scientific|equation)\b|वैज्ञानिक|विज्ञान|भौतिक|रसायन|जीव|गणित|सूत्र""", RegexOption.IGNORE_CASE),
            55,
            "SCIENTIFIC CHECK: define quantities and units; state assumptions and domain; check dimensions and boundary cases; distinguish observation, model, interpretation and hypothesis."
        )
    )

    /**
     * Extracts only the current request when the caller has appended the
     * known context-intelligence block. Historical context must not trigger
     * task checklists for the current request.
     */
    private fun currentRequestForClassification(userPrompt: String): String =
        userPrompt.substringBefore("\n\n[QUANTUM AI CONTEXT INTELLIGENCE")

    fun enhancePrompt(userPrompt: String): String = buildString {
        // Keep the actual request first because backend byte-budget compaction
        // removes trailing content before it can remove the user's question.
        append("[CURRENT USER REQUEST]\n")
        append(userPrompt.trim())
        append("\n\n")
        append(INSTRUCTIONS.trim())
        append("\n\n")
        append(taskSpecificGuidance(currentRequestForClassification(userPrompt)))
        append("\n\n[ANSWERING RULE]\n")
        append("Answer the current request directly if understandable. Never ask the user to rewrite a clear question. ")
        append("Keep short answers short; ask for clarification only when an essential fact is missing.")
    }

    private fun taskSpecificGuidance(prompt: String): String {
        val selected = CHECKS
            .filter { it.pattern.containsMatchIn(prompt) }
            .sortedByDescending { it.priority }
            .take(4)

        val guidance = if (selected.isEmpty()) {
            listOf("GENERAL CHECK: identify the question, constraints and unknowns; separate facts from assumptions; check contradictions and edge cases.")
        } else {
            selected.map { it.instruction }
        }

        return buildString {
            append("[TASK-SPECIFIC QUALITY CHECKLIST — no private chain-of-thought]\n")
            guidance.forEach { append("- ").append(it).append("\n") }
            append("FINAL SELF-CHECK: address the actual request; do not invent facts, sources, tool use or test results; state meaningful uncertainty.")
        }
    }
}
