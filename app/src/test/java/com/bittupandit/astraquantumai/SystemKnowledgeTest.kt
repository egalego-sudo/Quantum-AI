package com.bittupandit.astraquantumai

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SystemKnowledgeTest {
    private fun facts(
        backendReachable: Boolean? = true,
        onlineInferenceVerified: Boolean = false,
        tokenConfigured: Boolean = true,
        offlineInstalled: Boolean = false,
        offlineReady: Boolean = false,
        memoryCount: Int = 0,
        backendReport: BackendSystemReport = BackendSystemReport.NONE
    ) = RuntimeFacts(
        packageName = "com.bittupandit.astraquantumai",
        versionName = "2.5.6",
        versionCode = 502L,
        provider = "Groq",
        chatModel = "openai/gpt-oss-20b",
        visionModel = "qwen/qwen3.8-27b",
        backendUrl = "https://astraquantum-ai.onrender.com",
        tokenConfigured = tokenConfigured,
        backendReachable = backendReachable,
        onlineInferenceVerified = onlineInferenceVerified,
        backendReport = backendReport,
        offlineModelInstalled = offlineInstalled,
        offlineEngineReady = offlineReady,
        voiceAvailable = null,
        memoryCount = memoryCount,
        projectCount = 0,
        chatTurns = 2,
        cloudMemoryOptIn = false,
        signedIn = false,
        appLockEnabled = true,
        deepResearchEnabled = false,
        fileAnalyzedInThisChat = false
    )

    private fun snapshot(
        backendReachable: Boolean? = true,
        onlineInferenceVerified: Boolean = false,
        tokenConfigured: Boolean = true,
        offlineInstalled: Boolean = false,
        offlineReady: Boolean = false,
        memoryCount: Int = 0,
        backendReport: BackendSystemReport = BackendSystemReport.NONE
    ): SystemSnapshot = SystemRegistry.build(
        facts(backendReachable, onlineInferenceVerified, tokenConfigured, offlineInstalled, offlineReady, memoryCount, backendReport)
    )

    @Test
    fun identityIsReportedFromTheInstalledApp() {
        val answer = SystemAwareness.answer(
            SelfQuestion.IDENTITY,
            snapshot(),
            AnswerLanguage.HINDI
        )
        assertTrue(answer.contains("QUANTUM AI"))
        assertTrue(answer.contains("com.bittupandit.astraquantumai"))
        assertTrue(answer.contains("2.5.6"))
        assertTrue(answer.contains("502"))
    }

    @Test
    fun creatorCreditIsExactInBothLanguages() {
        val hindi = SystemAwareness.answer(SelfQuestion.CREATOR, snapshot(), AnswerLanguage.HINDI)
        val english = SystemAwareness.answer(SelfQuestion.CREATOR, snapshot(), AnswerLanguage.ENGLISH)
        assertTrue(hindi.contains("Creator by Bittu Pandit"))
        assertTrue(english.contains("Creator by Bittu Pandit"))
        assertEquals("Bittu Pandit", SystemRegistry.CREATOR)
    }

    @Test
    fun modelAndProviderComeFromRuntimeFacts() {
        val report = BackendSystemReport(
            provider = "groq",
            chatModel = "server/reported-chat",
            visionModel = "server/reported-vision",
            capabilityStatus = mapOf("text_chat" to "NOT_TESTED"),
            fetched = true
        )
        val answer = SystemAwareness.answer(
            SelfQuestion.MODEL,
            snapshot(backendReport = report),
            AnswerLanguage.ENGLISH
        )
        assertTrue(answer.contains("server/reported-chat"))
        assertTrue(answer.contains("server/reported-vision"))
        assertTrue(answer.contains("groq"))
        assertTrue(answer.contains("not QUANTUM AI-owned trained weights"))
    }

    @Test
    fun chatModeAndCompleteAppStaySeparate() {
        val snap = snapshot()
        assertEquals(4, snap.chatModules().size)
        assertTrue(snap.appModules().size >= 15)
        assertNotNull(snap.module("chat.online_ai"))
        assertNotNull(snap.module("app.calculator"))
        val answer = SystemAwareness.answer(SelfQuestion.MODULES, snap, AnswerLanguage.ENGLISH)
        assertTrue(answer.contains("current chat mode"))
        assertTrue(answer.contains("complete QUANTUM AI app"))
    }

    @Test
    fun activeAndInactiveModulesDiffer() {
        val idle = snapshot(memoryCount = 0)
        assertEquals(CapabilityStatus.INACTIVE, idle.module("app.memory")?.status)
        val used = snapshot(memoryCount = 3)
        assertEquals(CapabilityStatus.ACTIVE, used.module("app.memory")?.status)

        val offlineIdle = snapshot(offlineInstalled = true)
        assertEquals(CapabilityStatus.INACTIVE, offlineIdle.module("app.offline_ai")?.status)
        val offlineReady = snapshot(offlineInstalled = true, offlineReady = true)
        assertEquals(CapabilityStatus.ACTIVE, offlineReady.module("app.offline_ai")?.status)
    }

    @Test
    fun codeOnlyIsNeverReportedAsActive() {
        val snap = snapshot()
        listOf("app.calculator", "app.science_lab", "app.quantum_lab", "app.files").forEach {
            assertEquals(CapabilityStatus.CODE_ONLY, snap.module(it)?.status)
        }
        val hindi = SystemAwareness.answer(SelfQuestion.FEATURE_COUNT, snap, AnswerLanguage.HINDI)
        assertFalse(hindi.contains("कैलकुलेटर = सक्रिय"))
        assertFalse(hindi.contains("साइंस लैब = सक्रिय"))
        val block = snap.promptBlock(AnswerLanguage.HINDI)
        assertTrue(block.contains("Calculator [app] = CODE_ONLY"))
        assertTrue(block.contains("Never call a non-ACTIVE module active"))
    }

    @Test
    fun uncheckedStateIsNotPresentedAsVerified() {
        val snap = snapshot(backendReachable = null)
        assertEquals(CapabilityStatus.NOT_TESTED, snap.module("chat.online_ai")?.status)
        assertEquals(CapabilityStatus.NOT_TESTED, snap.module("app.backend")?.status)
        val answer = SystemAwareness.answer(SelfQuestion.BACKEND, snap, AnswerLanguage.HINDI)
        assertTrue(answer.contains("अभी सत्यापित नहीं"))
        assertFalse(answer.contains("उपलब्ध (अंतिम सत्यापित health जाँच सफल)"))
    }


    @Test
    fun backendHealthAndConfigurationDoNotProveTextInference() {
        val configured = BackendSystemReport(
            provider = "groq",
            chatModel = "openai/gpt-oss-20b",
            visionModel = "",
            capabilityStatus = mapOf("text_chat" to "ACTIVE"),
            fetched = true
        )
        val snap = snapshot(backendReachable = true, backendReport = configured)
        assertEquals(CapabilityStatus.NOT_TESTED, snap.module("chat.online_ai")?.status)
        assertEquals(CapabilityStatus.ACTIVE, snap.module("app.backend")?.status)
    }

    @Test
    fun onlySuccessfulTextInferenceActivatesOnlineChat() {
        val snap = snapshot(backendReachable = true, onlineInferenceVerified = true)
        assertEquals(CapabilityStatus.ACTIVE, snap.module("chat.online_ai")?.status)
    }

    @Test
    fun backendDownIsNotReportedOnlineOrActive() {
        val snap = snapshot(backendReachable = false)
        assertEquals(CapabilityStatus.ERROR, snap.module("chat.online_ai")?.status)
        assertEquals(CapabilityStatus.ERROR, snap.module("app.backend")?.status)
        val answer = SystemAwareness.answer(SelfQuestion.BACKEND, snap, AnswerLanguage.ENGLISH)
        assertTrue(answer.contains("unreachable"))
        assertFalse(answer.contains("Backend: https://astraquantum-ai.onrender.com — reachable"))
        val capabilities = SystemAwareness.answer(SelfQuestion.CAPABILITIES, snap, AnswerLanguage.ENGLISH)
        assertTrue(capabilities.contains("Unavailable"))
        assertFalse(capabilities.contains("Online AI Chat = ACTIVE"))
    }

    @Test
    fun noSecretValueAppearsInAnswersOrPromptBlock() {
        val snap = snapshot()
        val block = snap.promptBlock(AnswerLanguage.ENGLISH)
        val answers = SelfQuestion.entries.joinToString("\n") {
            SystemAwareness.answer(it, snap, AnswerLanguage.ENGLISH) + "\n" +
                SystemAwareness.answer(it, snap, AnswerLanguage.HINDI)
        }
        val combined = block + "\n" + answers
        assertFalse(combined.contains("Bearer "))
        assertFalse(combined.contains("gsk_"))
        assertFalse(combined.contains("APP_ACCESS_TOKEN="))
        assertTrue(block.contains("api_token=configured"))
        assertTrue(block.contains("This block contains no secret"))
    }

    @Test
    fun answersExistInHindiAndEnglish() {
        val snap = snapshot()
        val hindi = SystemAwareness.answer(SelfQuestion.CAPABILITIES, snap, AnswerLanguage.HINDI)
        val english = SystemAwareness.answer(SelfQuestion.CAPABILITIES, snap, AnswerLanguage.ENGLISH)
        assertTrue(hindi.contains("✅ सत्यापित"))
        assertTrue(hindi.contains("सीमा:"))
        assertTrue(english.contains("✅ Verified"))
        assertTrue(english.contains("Limit:"))
        assertTrue(hindi.contains("Capability CI #104: PASS"))
        assertTrue(hindi.contains("51/51 tests"))
        assertTrue(hindi.contains("Android Build #519: PASS"))
        assertTrue(hindi.contains("Android Build #520: PASS"))
        assertTrue(hindi.contains("Build 510"))
        assertTrue(hindi.contains("public release job") && hindi.contains("SKIPPED"))
        assertTrue(english.contains("Capability CI #104: PASS"))
        assertTrue(english.contains("51/51 tests"))
        assertTrue(english.contains("Android Build #519: PASS"))
        assertTrue(english.contains("Android Build #520: PASS"))
        assertTrue(english.contains("Build 510"))
        assertTrue(english.contains("public release job") && english.contains("SKIPPED"))
        assertTrue(EngineeringVerificationHistory.fullHistoryHindi().contains("PR #65"))
        assertTrue(EngineeringVerificationHistory.fullHistoryHindi().contains("सभी merged PRs का पूर्ण index (90 merged PRs)"))
        assertTrue(EngineeringVerificationHistory.fullHistoryHindi().contains("PR #103"))
        assertTrue(EngineeringVerificationHistory.fullHistoryHindi().contains("PR #1"))
        assertTrue(EngineeringVerificationHistory.fullHistoryHindi().contains("PR #77"))
        assertTrue(EngineeringVerificationHistory.fullHistoryHindi().contains("PR #86 — OPEN / DRAFT"))
        assertTrue(EngineeringVerificationHistory.fullHistoryHindi().contains("13/13"))
        assertTrue(EngineeringVerificationHistory.fullHistoryHindi().contains("Build #520"))
        assertTrue(AnswerLanguage.forText("तुम कौन हो?") == AnswerLanguage.HINDI)
        assertTrue(AnswerLanguage.forText("Who are you?") == AnswerLanguage.ENGLISH)
    }

    @Test
    fun selfQuestionsAreDetectedInHindiAndEnglish() {
        assertEquals(SelfQuestion.IDENTITY, SystemAwareness.detect("तुम कौन हो?"))
        assertEquals(SelfQuestion.CREATOR, SystemAwareness.detect("तुम्हें किसने बनाया?"))
        assertEquals(SelfQuestion.MODEL, SystemAwareness.detect("तुम्हारा मॉडल कौन-सा है?"))
        assertEquals(SelfQuestion.BACKEND, SystemAwareness.detect("तुम्हारा Backend क्या है?"))
        assertEquals(SelfQuestion.MODULES, SystemAwareness.detect("कौन-कौन से मॉड्यूल सक्रिय हैं?"))
        assertEquals(SelfQuestion.FEATURE_COUNT, SystemAwareness.detect("ऐप में कितने फीचर काम कर रहे हैं?"))
        assertEquals(SelfQuestion.LIMITS, SystemAwareness.detect("तुम्हारी सीमाएँ क्या हैं?"))
        assertEquals(SelfQuestion.CAPABILITIES, SystemAwareness.detect("तुम्हारी क्षमताएँ क्या हैं?"))
        assertEquals(SelfQuestion.CREATOR, SystemAwareness.detect("Who created you?"))
        assertEquals(SelfQuestion.CAPABILITIES, SystemAwareness.detect("What can you do?"))
        assertEquals(SelfQuestion.IDENTITY, SystemAwareness.detect("Who are you?"))
        assertEquals(null, SystemAwareness.detect("Calculate 2 + 2"))
        assertEquals(null, SystemAwareness.detect("Explain how a backend works"))
        assertEquals(null, SystemAwareness.detect("What is a language model?"))
    }

    @Test
    fun promptBlockCarriesTheAuthoritativeRulesAndCounts() {
        val snap = snapshot(offlineInstalled = true, offlineReady = true)
        val block = snap.promptBlock(AnswerLanguage.HINDI)
        assertTrue(block.contains("QUANTUM AI SYSTEM KNOWLEDGE"))
        assertTrue(block.contains("creator=Bittu Pandit"))
        assertTrue(block.contains("verified_active_app_modules="))
        assertTrue(block.contains("current_chat_mode"))
        assertTrue(block.contains("Offline AI [app] = ACTIVE"))
        assertTrue(block.contains("उत्तर उपयोगकर्ता की भाषा"))
    }
}
