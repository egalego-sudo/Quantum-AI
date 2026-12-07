package com.bittupandit.astraquantumai

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ScientificIntelligenceTest {
    @Test
    fun enhancedPromptContainsSevenConciseQualityLayersAndKeepsRequestFirst() {
        val question = "Explain a difficult problem"
        val prompt = ScientificIntelligence.enhancePrompt(question)
        listOf(
            "DEEP REASONING",
            "MULTI-LAYER THINKING",
            "SELF-CORRECTION",
            "SCIENTIFIC & SOURCE VERIFICATION",
            "CREATIVE INTELLIGENCE",
            "CONTEXT & MEMORY REASONING",
            "STRATEGIC PLANNING"
        ).forEach { assertTrue("Missing layer: $it", prompt.contains(it)) }
        assertTrue(prompt.startsWith("[CURRENT USER REQUEST]\n$question"))
        assertTrue(prompt.contains("not a claim that hidden reasoning is exposed or guaranteed"))
    }

    @Test
    fun clearShortQuestionsAreAnsweredDirectly() {
        val prompt = ScientificIntelligence.enhancePrompt("2 + 2 कितना है?")
        assertTrue(prompt.contains("Never ask the user to rewrite a clear question"))
        assertTrue(prompt.contains("Keep short answers short"))
    }

    @Test
    fun selectsRootCauseAndSoftwareChecksForHindiDebugRequest() {
        val prompt = ScientificIntelligence.enhancePrompt("Android app error का मूल कारण खोजकर code fix करो")
        assertTrue(prompt.contains("ROOT-CAUSE CHECK"))
        assertTrue(prompt.contains("SOFTWARE CHECK"))
        assertTrue(prompt.contains("regression check"))
    }

    @Test
    fun selectsResearchAndExperimentChecks() {
        val prompt = ScientificIntelligence.enhancePrompt("इस hypothesis पर research करके experiment design करो")
        assertTrue(prompt.contains("RESEARCH CHECK"))
        assertTrue(prompt.contains("EXPERIMENT CHECK"))
        assertTrue(prompt.contains("UNVERIFIED"))
    }

    @Test
    fun selectsAiAndEducationChecksWithoutClaimingTrainedCapability() {
        val ai = ScientificIntelligence.enhancePrompt("Transformer foundation model with RAG बनाना है")
        val learning = ScientificIntelligence.enhancePrompt("मुझे calculus शुरुआत से समझाइए")
        assertTrue(ai.contains("AI ENGINEERING CHECK"))
        assertTrue(ai.contains("trained model capability"))
        assertTrue(learning.contains("EDUCATION CHECK"))
        assertTrue(learning.contains("worked example"))
    }

    @Test
    fun avoidsCodeSubstringAndGenericGoOrCFalsePositives() {
        for (promptText in listOf("encode this value", "barcode scanner", "go to market strategy", "C is a musical note")) {
            val prompt = ScientificIntelligence.enhancePrompt(promptText)
            assertFalse("Unexpected software check for: $promptText", prompt.contains("SOFTWARE CHECK"))
        }
    }

    @Test
    fun recognizesExplicitProgrammingLanguageNames() {
        val languages = listOf(
            "Python", "JavaScript", "TypeScript", "Java", "Kotlin", "C++", "C#",
            "C language", "Go language", "Golang", "Rust", "PHP", "Swift", "SQL",
            "HTML", "CSS", "Verilog", "SystemVerilog", "Bash"
        )
        languages.forEach { language ->
            assertTrue("Language not recognized: $language",
                ScientificIntelligence.enhancePrompt(language).contains("SOFTWARE CHECK"))
        }
    }

    @Test
    fun genericWhatIsAndHowDoesItWorkDoNotForceEducationChecklist() {
        for (question in listOf("क्या है?", "यह कैसे काम करता है?")) {
            assertFalse(ScientificIntelligence.enhancePrompt(question).contains("EDUCATION CHECK"))
        }
        assertTrue(ScientificIntelligence.enhancePrompt("इसे समझाइए").contains("EDUCATION CHECK"))
    }

    @Test
    fun selectsAtMostFourChecksByExplicitPriority() {
        val prompt = ScientificIntelligence.enhancePrompt(
            "AI research hypothesis experiment code debugging physics decision strategy"
        )
        val checks = prompt.lines().filter { it.startsWith("- ") && it.contains("CHECK:") }
        assertTrue(checks.size <= 4)
        assertTrue(checks.first().contains("ROOT-CAUSE CHECK"))
        assertTrue(ScientificIntelligence.enhancePrompt("नमस्ते").contains("GENERAL CHECK"))
    }

    @Test
    fun previousContextDoesNotPolluteCurrentTaskClassification() {
        val question = "मुझे calculus समझाइए\n\n[QUANTUM AI CONTEXT INTELLIGENCE]\nपुरानी बातचीत में research root cause experiment और code हैं"
        val prompt = ScientificIntelligence.enhancePrompt(question)
        assertTrue(prompt.contains("EDUCATION CHECK"))
        assertFalse(prompt.contains("ROOT-CAUSE CHECK"))
        assertFalse(prompt.contains("RESEARCH CHECK"))
        assertFalse(prompt.contains("EXPERIMENT CHECK"))
    }

    @Test
    fun doesNotClaimGuaranteedCorrectnessOrInventedVerification() {
        val prompt = ScientificIntelligence.enhancePrompt("Check this claim")
        // Normalize case and line wrapping: the source intentionally wraps
        // long instructions across lines, but the rendered prompt preserves them.
        val normalized = prompt.lowercase().replace(Regex("""\\s+"""), " ")
        assertTrue(normalized.contains("never invent sources, browsing, tests or evidence"))
        assertTrue(normalized.contains("do not invent facts, sources, tool use or test results"))
        assertTrue(normalized.contains("never reveal private hidden chain-of-thought or claim guaranteed correctness"))
    }
}
