package com.bittupandit.astraquantumai

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

@Composable
internal fun Phase1Screen() {
    var token by remember { mutableStateOf("") }
    var mathExpression by remember { mutableStateOf("2 + 3 * 4") }
    var logicExpression by remember { mutableStateOf("p or not p") }
    var unitValue by remember { mutableStateOf("5") }
    var unitFrom by remember { mutableStateOf("km") }
    var unitTo by remember { mutableStateOf("m") }
    var result by remember { mutableStateOf("") }
    var error by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val ready = BuildConfig.DEBUG && Phase1SandboxPolicy.isAllowed(true, Phase1SandboxPolicy.BASE_URL) &&
        PrivateApiTokenPolicy.isValid(token.trim())

    fun execute(payload: JSONObject) {
        if (busy) return
        busy = true
        result = ""
        error = ""
        scope.launch {
            try {
                val response = withContext(Dispatchers.IO) {
                    postPhase1SandboxJson(Phase1SandboxPolicy.BASE_URL, token, payload)
                }
                result = response.toString(2)
            } catch (failure: Exception) {
                error = failure.message ?: "Phase 1 Sandbox अनुरोध विफल हुआ।"
            } finally {
                busy = false
            }
        }
    }

    Column(
        Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("QUANTUM AI · PHASE 1", color = Color(0xFFE8C56A), fontSize = 18.sp, fontWeight = FontWeight.Black)
        Text(
            "यह स्क्रीन केवल Debug build और आपके कंप्यूटर पर चल रहे local Test/Sandbox backend के लिए है। Production API और Release APK से कनेक्शन प्रतिबंधित है।",
            color = Color(0xFFB4B4B4), fontSize = 12.sp
        )
        Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF303030))) {
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("LOCAL SANDBOX AUTHENTICATION", color = Color(0xFFE8C56A), fontWeight = FontWeight.Bold)
                OutlinedTextField(
                    value = token,
                    onValueChange = { token = it; error = ""; result = "" },
                    modifier = Modifier.fillMaxWidth().testTag("phase1_test_token"),
                    label = { Text("64-character private TEST token") },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true
                )
                Text(
                    if (ready) "Local emulator endpoint तैयार है: 10.0.2.2:8080"
                    else "Local Test backend चालू करें और उसका test token दर्ज करें। Token इस स्क्रीन में सेव नहीं होता।",
                    color = if (ready) Color(0xFF9BE3B0) else Color(0xFFB4B4B4),
                    fontSize = 11.sp
                )
            }
        }
        Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF303030))) {
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("01 · EXACT MATH ENGINE", color = Color(0xFFE8C56A), fontWeight = FontWeight.Bold)
                OutlinedTextField(mathExpression, { mathExpression = it }, Modifier.fillMaxWidth().testTag("phase1_math_expression"), label = { Text("गणितीय expression") })
                Button(
                    enabled = ready && !busy && mathExpression.isNotBlank(),
                    onClick = { execute(JSONObject().put("capability", "math").put("operation", "evaluate").put("expression", mathExpression)) },
                    modifier = Modifier.fillMaxWidth().testTag("phase1_run_math")
                ) { Text(if (busy) "जाँच जारी है…" else "Math Agent चलाएँ") }
            }
        }
        Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF303030))) {
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("02 · PROPOSITIONAL LOGIC", color = Color(0xFFE8C56A), fontWeight = FontWeight.Bold)
                OutlinedTextField(logicExpression, { logicExpression = it }, Modifier.fillMaxWidth().testTag("phase1_logic_expression"), label = { Text("Logic expression") })
                Button(
                    enabled = ready && !busy && logicExpression.isNotBlank(),
                    onClick = { execute(JSONObject().put("capability", "logic").put("operation", "analyze").put("expression", logicExpression)) },
                    modifier = Modifier.fillMaxWidth().testTag("phase1_run_logic")
                ) { Text("Logic Agent चलाएँ") }
            }
        }
        Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF303030))) {
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("03 · DIMENSION-SAFE UNITS", color = Color(0xFFE8C56A), fontWeight = FontWeight.Bold)
                OutlinedTextField(unitValue, { unitValue = it }, Modifier.fillMaxWidth().testTag("phase1_unit_value"), label = { Text("मात्रा") }, singleLine = true)
                OutlinedTextField(unitFrom, { unitFrom = it }, Modifier.fillMaxWidth().testTag("phase1_unit_from"), label = { Text("From unit (जैसे km)") }, singleLine = true)
                OutlinedTextField(unitTo, { unitTo = it }, Modifier.fillMaxWidth().testTag("phase1_unit_to"), label = { Text("To unit (जैसे m)") }, singleLine = true)
                Button(
                    enabled = ready && !busy && unitValue.toDoubleOrNull()?.isFinite() == true && unitFrom.isNotBlank() && unitTo.isNotBlank(),
                    onClick = {
                        val amount = unitValue.toDoubleOrNull()
                        if (amount == null || !amount.isFinite()) error = "मात्रा एक finite number होनी चाहिए।"
                        else execute(JSONObject().put("capability", "units").put("operation", "convert")
                            .put("value", amount).put("from", unitFrom.trim()).put("to", unitTo.trim()))
                    },
                    modifier = Modifier.fillMaxWidth().testTag("phase1_run_units")
                ) { Text("Units Agent चलाएँ") }
            }
        }
        if (error.isNotBlank()) Text(error, color = Color(0xFFFFB4AB), fontSize = 12.sp)
        if (result.isNotBlank()) {
            Text("Agent Engine response", color = Color(0xFFE8C56A), fontWeight = FontWeight.Bold)
            SelectionContainer { Text(result, color = Color(0xFFECECEC), fontSize = 12.sp, modifier = Modifier.testTag("phase1_response")) }
        }
        Text("Creator by Bittu Pandit", color = Color(0xFFE8C56A), fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
    }
}
