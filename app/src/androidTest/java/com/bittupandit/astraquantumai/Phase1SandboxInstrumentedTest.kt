package com.bittupandit.astraquantumai

import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.BeforeClass
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class Phase1SandboxInstrumentedTest {
    companion object {
        // This is a public dummy CI-only credential, not a production secret.
        private const val PHASE1_TEST_TOKEN = "7777777777777777777777777777777777777777777777777777777777777777"

        @BeforeClass
        @JvmStatic
        fun disableDeviceLockForAutomatedUiTest() {
            val context = InstrumentationRegistry.getInstrumentation().targetContext
            context.getSharedPreferences("quantum_app_security", android.content.Context.MODE_PRIVATE)
                .edit().putBoolean("app_lock_enabled", false).commit()
        }
    }

    @get:Rule
    val composeRule = createAndroidComposeRule<MainActivity>()

    @Test
    fun mathLogicAndUnitsExecuteThroughAuthenticatedLocalAgentEngine() {
        composeRule.waitUntil(timeoutMillis = 20_000) {
            composeRule.onAllNodesWithText("Memory", substring = false).fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.onNodeWithTag("main_navigation")
            .performScrollToNode(hasTestTag("nav_Phase 1"))
        composeRule.onNodeWithTag("nav_Phase 1").performClick()
        composeRule.onNodeWithTag("phase1_test_token").performTextInput(PHASE1_TEST_TOKEN)

        composeRule.onNodeWithTag("phase1_run_math").performScrollTo().performClick()
        composeRule.waitUntil(timeoutMillis = 15_000) {
            composeRule.onAllNodesWithText("\"value\": \"14\"", substring = true)
                .fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.onNodeWithTag("phase1_response").assertTextContains("\"value\": \"14\"", substring = true)

        composeRule.onNodeWithTag("phase1_run_logic").performScrollTo().performClick()
        composeRule.waitUntil(timeoutMillis = 15_000) {
            composeRule.onAllNodesWithText("\"tautology\": true", substring = true)
                .fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.onNodeWithTag("phase1_response").assertTextContains("\"tautology\": true", substring = true)

        composeRule.onNodeWithTag("phase1_run_units").performScrollTo().performClick()
        composeRule.waitUntil(timeoutMillis = 15_000) {
            composeRule.onAllNodesWithText("\"value\": 5000", substring = true)
                .fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.onNodeWithTag("phase1_response").assertTextContains("\"unit\": \"m\"", substring = true)
        composeRule.onNodeWithTag("phase1_response").assertTextContains("5000", substring = true)
    }
}
