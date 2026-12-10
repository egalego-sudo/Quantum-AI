package com.bittupandit.astraquantumai

import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.isToggleable
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONArray
import org.json.JSONObject
import org.junit.BeforeClass
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class MainActivityCoreFlowTest {
    companion object {
        @BeforeClass
        @JvmStatic
        fun disableDeviceLockForAutomatedUiTest() {
            val context = InstrumentationRegistry.getInstrumentation().targetContext
            context.getSharedPreferences("quantum_app_security", android.content.Context.MODE_PRIVATE)
                .edit()
                .putBoolean("app_lock_enabled", false)
                .commit()

            val masterKey = MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
            val secure = EncryptedSharedPreferences.create(
                context,
                "quantum_private_secure",
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            )
            val seededHistory = JSONArray()
                .put(JSONObject().put("from", "USER").put("text", "QUANTUM-AI chat restore smoke check"))
                .put(JSONObject().put("from", "QUANTUM AI").put("text", "नमस्ते — chat history restored"))
            secure.edit().clear().putString("chat_history", seededHistory.toString()).commit()
        }
    }

    @get:Rule
    val composeRule = createAndroidComposeRule<MainActivity>()

    @Test
    fun filesScreenAlwaysShowsAnalysisFeedbackAndDisablesAnalyzeWithoutSelection() {
        composeRule.waitUntil(timeoutMillis = 15_000) {
            composeRule.onAllNodesWithText("Memory", substring = false).fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.onNodeWithTag("main_navigation").performScrollToNode(hasTestTag("nav_Files"))
        composeRule.onNodeWithTag("nav_Files").performClick()
        composeRule.onNodeWithText("QUANTUM AI FILE INTELLIGENCE").fetchSemanticsNode()
        composeRule.onNodeWithTag("file_analysis_status").fetchSemanticsNode()
        composeRule.onNodeWithText("AI से विश्लेषण").assertIsNotEnabled()
    }

    @Test
    fun chatNavigationAndPrivateMemorySurviveActivityRecreation() {
        composeRule.waitUntil(timeoutMillis = 15_000) {
            composeRule.onAllNodesWithText("Memory", substring = false).fetchSemanticsNodes().isNotEmpty()
        }

        composeRule.onNodeWithText("AI Chat", useUnmergedTree = true).performClick()
        composeRule.onNodeWithText("AI CONVERSATION").fetchSemanticsNode()
        composeRule.onNodeWithTag("chat_message_QUANTUM-AI chat restore smoke check").fetchSemanticsNode()

        composeRule.onNodeWithTag("main_navigation").performScrollToNode(hasTestTag("nav_Memory"))
        composeRule.onNodeWithTag("nav_Memory").performClick()
        composeRule.onNodeWithText("ADVANCED PRIVATE MEMORY").fetchSemanticsNode()

        // Personal context must be opt-in, not silently enabled by default.
        composeRule.onAllNodes(isToggleable()).onFirst().assertIsOff()

        composeRule.onAllNodes(hasSetTextAction()).onFirst().performTextInput("QUANTUM-AI emulator persistence check")
        composeRule.onNodeWithText("Memory में सेव करें").performClick()
        composeRule.onNodeWithText("QUANTUM-AI emulator persistence check", substring = true).fetchSemanticsNode()

        composeRule.activityRule.scenario.recreate()
        composeRule.waitUntil(timeoutMillis = 15_000) {
            composeRule.onAllNodesWithText("Memory", substring = false).fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.onNodeWithTag("main_navigation").performScrollToNode(hasTestTag("nav_AI Chat"))
        composeRule.onNodeWithTag("nav_AI Chat").performClick()
        composeRule.onNodeWithTag("chat_message_QUANTUM-AI chat restore smoke check").fetchSemanticsNode()
        composeRule.onNodeWithTag("main_navigation").performScrollToNode(hasTestTag("nav_Memory"))
        composeRule.onNodeWithTag("nav_Memory").performClick()
        composeRule.onNodeWithText("ADVANCED PRIVATE MEMORY").fetchSemanticsNode()
        composeRule.onNodeWithText("QUANTUM-AI emulator persistence check", substring = true).fetchSemanticsNode()

        // Project notes are private local data and should survive Activity recreation too.
        composeRule.onNodeWithTag("main_navigation").performScrollToNode(hasTestTag("nav_Projects"))
        composeRule.onNodeWithTag("nav_Projects").performClick()
        composeRule.onNodeWithText("PROJECT WORKSPACE").fetchSemanticsNode()
        composeRule.onNodeWithTag("project_input").performTextInput("QUANTUM-AI project persistence check")
        composeRule.onNodeWithText("प्रोजेक्ट / नोट सेव करें").performClick()
        composeRule.waitUntil(timeoutMillis = 15_000) { composeRule.onAllNodesWithText("QUANTUM-AI project persistence check", substring = true).fetchSemanticsNodes().isNotEmpty() }

        composeRule.activityRule.scenario.recreate()
        composeRule.waitUntil(timeoutMillis = 15_000) {
            composeRule.onAllNodesWithText("Settings", substring = false).fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.onNodeWithTag("main_navigation").performScrollToNode(hasTestTag("nav_Projects"))
        composeRule.onNodeWithTag("nav_Projects").performClick()
        composeRule.onNodeWithText("QUANTUM-AI project persistence check", substring = true).fetchSemanticsNode()

        composeRule.onNodeWithTag("main_navigation").performScrollToNode(hasTestTag("nav_Settings"))
        composeRule.onNodeWithTag("nav_Settings").performClick()
        composeRule.onNodeWithText("CONNECTION & SECURITY SETTINGS").fetchSemanticsNode()
        composeRule.onNodeWithText("App Lock").fetchSemanticsNode()

        // Leave the emulator's app data clean for any following tests.
        composeRule.onNodeWithTag("main_navigation").performScrollToNode(hasTestTag("nav_Projects"))
        composeRule.onNodeWithTag("nav_Projects").performClick()
        composeRule.onNodeWithText("सभी प्रोजेक्ट नोट मिटाएँ").performClick()
        composeRule.onNodeWithTag("main_navigation").performScrollToNode(hasTestTag("nav_Memory"))
        composeRule.onNodeWithTag("nav_Memory").performClick()
        composeRule.onNodeWithText("सभी Memory मिटाएँ और उपयोग बंद करें").performClick()
    }

    @Test
    fun agentPreviewCannotBeConfirmedWhenBackendAuthenticationFails() {
        composeRule.waitUntil(timeoutMillis = 15_000) {
            composeRule.onAllNodesWithText("Memory", substring = false).fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.onNodeWithTag("main_navigation").performScrollToNode(hasTestTag("nav_Action"))
        composeRule.onNodeWithTag("nav_Action").performClick()
        composeRule.waitUntil(timeoutMillis = 10_000) {
            composeRule.onAllNodesWithText("QUANTUM AI ACTION INTELLIGENCE", substring = false)
                .fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.onNodeWithText("कौन-सा काम पूरा करना है?").performTextInput("Authentication failure must not create a confirmable preview")
        composeRule.onNodeWithText("कार्य-योजना तैयार करें").performClick()

        composeRule.waitUntil(timeoutMillis = 30_000) {
            composeRule.onAllNodesWithText(
                "Backend से योजना नहीं मिली; पुष्टि उपलब्ध नहीं है।",
                substring = false
            ).fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.onNodeWithText("Preview की पुष्टि करके स्वीकृत कार्रवाई चलाएँ").assertIsNotEnabled()
    }

    @Test
    fun authenticatedAgentCompletesPreviewConfirmationAndAndroidActionEndToEnd() {
        // The emulator reaches the real Node backend running on the CI host.
        AgentE2ETestConfig.backendUrl = "http://10.0.2.2:8080"
        AgentE2ETestConfig.accessToken = "quantum-ci-agent-e2e-token-2026-only"
        AgentE2ETestConfig.planText = "CI test plan: save the explicitly requested note after authenticated preview and confirmation."

        try {
            composeRule.waitUntil(timeoutMillis = 15_000) {
                composeRule.onAllNodesWithText("Memory", substring = false).fetchSemanticsNodes().isNotEmpty()
            }
            composeRule.onNodeWithTag("main_navigation").performScrollToNode(hasTestTag("nav_Action"))
            composeRule.onNodeWithTag("nav_Action").performClick()
            composeRule.waitUntil(timeoutMillis = 10_000) {
                composeRule.onAllNodesWithText("QUANTUM AI ACTION INTELLIGENCE", substring = false)
                    .fetchSemanticsNodes().isNotEmpty()
            }

            val marker = "QUANTUM_AUTHENTICATED_AGENT_E2E_NOTE"
            composeRule.onNodeWithText("कौन-सा काम पूरा करना है?").performTextInput("save note $marker")
            composeRule.onNodeWithText("कार्य-योजना तैयार करें").performClick()

            composeRule.waitUntil(timeoutMillis = 20_000) {
                composeRule.onAllNodesWithText("Backend Preview तैयार", substring = true)
                    .fetchSemanticsNodes().isNotEmpty()
            }
            composeRule.onNodeWithText("Preview की पुष्टि करके स्वीकृत कार्रवाई चलाएँ").performClick()
            composeRule.onNodeWithText("save_note", substring = true).fetchSemanticsNode()
            composeRule.onNodeWithText("हाँ, योजना की पुष्टि करें").performClick()

            composeRule.waitUntil(timeoutMillis = 20_000) {
                composeRule.onAllNodesWithText("Backend पुष्टि सफल", substring = true)
                    .fetchSemanticsNodes().isNotEmpty()
            }
            composeRule.onNodeWithText("Agent Engine 3/3 validation tasks", substring = true).fetchSemanticsNode()
            composeRule.onNodeWithText("नोट की सामग्री सत्यापित हुई", substring = true).fetchSemanticsNode()

            composeRule.onNodeWithTag("main_navigation").performScrollToNode(hasTestTag("nav_Projects"))
            composeRule.onNodeWithTag("nav_Projects").performClick()
            composeRule.waitUntil(timeoutMillis = 10_000) {
                composeRule.onAllNodesWithText(marker, substring = true).fetchSemanticsNodes().isNotEmpty()
            }
        } finally {
            AgentE2ETestConfig.clear()
        }
    }

    @Test
    fun androidAgentExecutorRejectsUnsafeActionsAndKeepsReviewManual() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val manual = executeConfirmedAgentAction(context, JSONObject().put("type", "manual_review").put("value", ""))
        assert(manual.contains("Manual Review"))

        val note = executeConfirmedAgentAction(context, JSONObject().put("type", "save_note").put("value", "Safe local note"))
        assert(note.contains("नोट की सामग्री सत्यापित हुई"))

        listOf(
            JSONObject().put("type", "open_url").put("value", "http://example.com"),
            JSONObject().put("type", "dial_number").put("value", "123"),
            JSONObject().put("type", "compose_email").put("value", "not-an-email"),
            JSONObject().put("type", "unknown_action").put("value", "anything")
        ).forEach { action ->
            val rejected = runCatching { executeConfirmedAgentAction(context, action) }
            assert(rejected.isFailure) { "Unsafe or unsupported action was accepted: ${action.optString("type")}" }
        }
    }

}
