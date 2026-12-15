package com.bittupandit.astraquantumai

import androidx.compose.ui.test.assertExists
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import org.junit.Rule
import org.junit.Test

class SolverScreensInstrumentedTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun calculatorShowsLocalAndBackendCrossCheckWithoutEnablingMissingBackend() {
        composeRule.setContent { ExpressionCalculatorScreen(backend = "") }
        composeRule.onNodeWithText("सटीक गणना करें").assertExists()
        composeRule.onNodeWithText("Backend से स्वतंत्र Cross-check").assertExists()
        composeRule.onNodeWithText("Backend से स्वतंत्र Cross-check").assertIsNotEnabled()
    }

    @Test
    fun scienceLabShowsFormalLogicAndScientificBackendSolvers() {
        composeRule.setContent { ScienceLabScreen(backend = "") }
        composeRule.onNodeWithText("FORMAL LOGIC · AUTHENTICATED BACKEND SOLVER").assertExists()
        composeRule.onNodeWithText("Backend truth table जाँचें").assertIsNotEnabled()
        composeRule.onNodeWithText("Backend से Quadratic Cross-check").assertIsNotEnabled()
        composeRule.onNodeWithText("Backend से Newton's Law Cross-check").assertIsNotEnabled()
    }
}
