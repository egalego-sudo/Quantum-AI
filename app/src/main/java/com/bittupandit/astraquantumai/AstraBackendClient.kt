package com.bittupandit.astraquantumai

import android.app.Activity
import android.content.Context
import android.content.SharedPreferences
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.speech.RecognizerIntent
import android.speech.tts.TextToSpeech
import android.util.Base64
import android.widget.Toast
import android.widget.TextView
import androidx.fragment.app.FragmentActivity
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import org.json.JSONObject
import org.json.JSONArray
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.Locale
import io.noties.markwon.Markwon
import io.noties.markwon.ext.tables.TablePlugin


internal fun isTrustedBackend(baseUrl: String): Boolean = runCatching {
    val parsed = URL(baseUrl.trim().trimEnd('/'))
    parsed.protocol == "https" && parsed.host.equals("astraquantum-ai.onrender.com", ignoreCase = true) && parsed.port == -1
}.getOrDefault(false)

internal fun checkAstraBackend(baseUrl: String): String {
    if (baseUrl.isBlank()) return "त्रुटि: Backend URL खाली है।"
    return try {
        val clean = baseUrl.trim().trimEnd('/')
        if (!isTrustedBackend(clean)) return "त्रुटि: केवल आधिकारिक QUANTUM AI backend स्वीकार है।"
        val connection = (URL("$clean/health").openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 8000
            readTimeout = 8000
        }
        val code = connection.responseCode
        val body = BoundedInputReader.readText(
            if (code in 200..299) connection.inputStream else connection.errorStream,
            64 * 1024,
            "Backend health response is too large."
        )
        connection.disconnect()
        if (code !in 200..299) "सर्वर उपलब्ध नहीं · HTTP $code"
        else {
            val json = JSONObject(body)
            if (json.optBoolean("ok")) "Backend server reachable · AI API/model की अलग जाँच अभी नहीं हुई।"
            else "सर्वर मिला, पर health check सफल नहीं हुआ।"
        }
    } catch (e: Exception) {
        "कनेक्शन विफल: " + (e.message ?: "नेटवर्क त्रुटि")
    }
}

internal fun quantumApiRequest(baseUrl: String, path: String, method: String, payload: JSONObject? = null): String {
    if (baseUrl.isBlank()) return "QUANTUM AI backend URL सेव करें।"
    return try {
        val clean = baseUrl.trim().trimEnd('/')
        if (!isTrustedBackend(clean)) return "सुरक्षा के लिए केवल आधिकारिक QUANTUM AI backend स्वीकार है।"
        val connection = (URL(clean + path).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 20000
            readTimeout = 150000
            doOutput = method == "POST"
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            setRequestProperty("Authorization", "Bearer " + AppSecurity.accessToken)
        }
        if (method == "POST" && payload != null) {
            connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
        }
        val code = connection.responseCode
        val stream = if (code in 200..299) connection.inputStream else connection.errorStream
        val body = BoundedInputReader.readText(stream, 12 * 1024 * 1024, "Quantum response is too large.")
        connection.disconnect()
        if (code !in 200..299) {
            val message = runCatching { JSONObject(body).optString("error") }.getOrDefault("")
            "Quantum सेवा त्रुटि (HTTP " + code + "): " + message.ifBlank { body.take(250) }
        } else {
            runCatching { JSONObject(body).toString(2) }.getOrElse { body }
        }
    } catch (error: Exception) {
        "Quantum connection विफल: " + (error.message ?: "नेटवर्क त्रुटि")
    }
}

/**
 * Reads the authenticated, secret-free server configuration report.
 * A failure returns [BackendSystemReport.NONE]; it never guesses values.
 */
internal fun fetchBackendSystemReport(baseUrl: String): BackendSystemReport {
    if (baseUrl.isBlank()) return BackendSystemReport.NONE
    return try {
        val clean = baseUrl.trim().trimEnd('/')
        if (!isTrustedBackend(clean)) return BackendSystemReport.NONE
        val connection = (URL("$clean/v1/system").openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 8000
            readTimeout = 12000
            setRequestProperty("Authorization", "Bearer " + AppSecurity.accessToken)
        }
        val code = connection.responseCode
        val body = BoundedInputReader.readText(
            if (code in 200..299) connection.inputStream else connection.errorStream,
            64 * 1024,
            "System report is too large."
        )
        connection.disconnect()
        if (code !in 200..299) return BackendSystemReport.NONE
        val json = JSONObject(body)
        val models = json.optJSONObject("models")
        val capabilities = json.optJSONArray("capabilities")
        val statuses = mutableMapOf<String, String>()
        if (capabilities != null) {
            for (index in 0 until capabilities.length()) {
                val item = capabilities.optJSONObject(index) ?: continue
                val id = item.optString("id")
                if (id.isNotBlank()) statuses[id] = item.optString("status")
            }
        }
        BackendSystemReport(
            provider = json.optString("provider"),
            chatModel = models?.optString("chat").orEmpty(),
            visionModel = models?.optString("vision").orEmpty(),
            capabilityStatus = statuses,
            fetched = true
        )
    } catch (_: Exception) {
        BackendSystemReport.NONE
    }
}

internal fun askResearch(baseUrl: String, query: String): String {
    if (baseUrl.isBlank()) return "QUANTUM AI backend URL सेव करें।"
    return try {
        val clean = baseUrl.trim().trimEnd('/')
        if (!isTrustedBackend(clean)) return "सुरक्षा के लिए केवल आधिकारिक QUANTUM AI backend स्वीकार है।"
        val connection = (URL(clean + "/v1/research").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 20000
            readTimeout = 150000
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            setRequestProperty("Authorization", "Bearer " + AppSecurity.accessToken)
        }
        val payload = JSONObject().put("query", query)
        connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
        val code = connection.responseCode
        val stream = if (code in 200..299) connection.inputStream else connection.errorStream
        val body = BoundedInputReader.readText(stream, 12 * 1024 * 1024, "Research response is too large.")
        connection.disconnect()
        if (code !in 200..299) {
            val message = runCatching { JSONObject(body).optString("error") }.getOrDefault("")
            "Deep Research त्रुटि (HTTP $code): " + message.ifBlank { body.take(180) }
        } else {
            val json = JSONObject(body)
            val report = json.optString("text")
            val meta = json.optJSONObject("research_meta")
            val sources = json.optJSONArray("sources") ?: JSONArray()
            val sourceText = buildString {
                for (index in 0 until sources.length()) {
                    val item = sources.optJSONObject(index) ?: continue
                    append("\n[").append(item.optInt("id")).append("] ")
                    append(item.optString("title")).append(" (").append(item.optString("year")).append(")")
                    val doi = item.optString("doi")
                    if (doi.isNotBlank()) {
                        append("\nDOI: ").append(doi)
                        append(" · Crossref: ").append(item.optString("doi_verification", "NOT_REPORTED"))
                    }
                    append("\n").append(item.optString("url")).append("\n")
                }
            }
            buildString {
                append(report)
                if (meta != null) {
                    append("\n\nशोध कवरेज: ")
                    append(meta.optInt("unique_source_count")).append(" अलग स्रोत; ")
                    append(meta.optInt("open_full_texts_fetched")).append(" पूरे टेक्स्ट दस्तावेज़ प्राप्त।")
                    append("\nपूरे टेक्स्ट के प्रकार: ").append(meta.optJSONArray("full_text_types")?.let { arr -> if (arr.length() == 0) "कोई नहीं" else (0 until arr.length()).joinToString(", ") { arr.optString(it) } } ?: "जानकारी उपलब्ध नहीं")
                    append("\nस्रोत प्रकार: ").append(meta.optJSONArray("source_types")?.let { arr -> (0 until arr.length()).joinToString(", ") { arr.optString(it) } } ?: "उपलब्ध")
                    append("\nDOI सत्यापन: ").append(meta.optInt("doi_title_matches")).append(" शीर्षक-मिलान / ").append(meta.optInt("doi_checks_attempted")).append(" जाँच")
                    append("\nरिपोर्ट में उपयोग किए गए स्रोत: ").append(meta.optInt("synthesis_source_count"))
                    append("\nशोध चरण: ").append(meta.optJSONArray("research_pipeline")?.let { arr -> (0 until arr.length()).joinToString(" → ") { arr.optString(it) } } ?: "उपलब्ध नहीं")
                    meta.optJSONObject("request_budget")?.let { budget ->
                        append("\nGroq बजट: ").append(budget.optInt("estimated_input_bytes")).append("/")
                            .append(budget.optInt("max_input_bytes")).append(" input bytes · ")
                            .append(budget.optInt("max_output_tokens")).append(" output tokens")
                        if (budget.optBoolean("compacted_after_413")) append(" · 413 के बाद compact किया गया")
                    }
                    append("\nसीमा: ").append(meta.optString("coverage_note"))
                }
                if (sourceText.isNotBlank()) append("\n\nस्रोत सूची\n").append(sourceText)
            }
        }
    } catch (error: Exception) {
        "Deep Research कनेक्शन विफल: " + (error.message ?: "नेटवर्क त्रुटि")
    }
}


/**
 * Executes only the small action allowlist returned by the authenticated
 * backend confirmation. Android's own dialer/mail/browser UI remains in
 * control; this code never places calls or sends messages.
 */
internal fun executeConfirmedAgentAction(context: Context, action: JSONObject?): String {
    val type = action?.optString("type").orEmpty()
    val value = action?.optString("value").orEmpty()
    val intent = when (type) {
        "open_url" -> {
            val uri = runCatching { Uri.parse(value) }.getOrNull()
                ?: throw IllegalArgumentException("Confirmed URL is invalid.")
            val host = uri.host.orEmpty().lowercase(Locale.ROOT)
            val isIpv4Literal = host.matches(Regex("^\\d{1,3}(?:\\.\\d{1,3}){3}$"))
            require(uri.scheme == "https" && host.isNotBlank() &&
                !host.equals("localhost", ignoreCase = true) &&
                !host.endsWith(".local", ignoreCase = true) &&
                !isIpv4Literal && !host.contains(":")) {
                "Only public HTTPS hostnames are allowed."
            }
            Intent(Intent.ACTION_VIEW, uri)
        }
        "dial_number" -> {
            val digits = value.filter { it.isDigit() }
            require(digits.length in 7..15 && value.matches(Regex("^[+0-9 ()-]{7,25}$"))) {
                "Confirmed phone number is invalid."
            }
            Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", value, null))
        }
        "compose_email" -> {
            require(value.matches(Regex("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$"))) {
                "Confirmed email address is invalid."
            }
            Intent(Intent.ACTION_SENDTO, Uri.fromParts("mailto", value, null))
        }
        "save_note" -> {
            require(value.isNotBlank() && value.length <= 2_000) { "Confirmed note is invalid." }
            return "नोट की सामग्री सत्यापित हुई; इसे निजी Project में सेव किया जाएगा।"
        }
        "manual_review" -> return "यह अनुरोध Manual Review में रखा गया; कोई बाहरी कार्रवाई नहीं चली।"
        else -> throw IllegalArgumentException("Unsupported confirmed Agent action.")
    }
    try {
        context.startActivity(intent)
    } catch (error: android.content.ActivityNotFoundException) {
        throw IllegalStateException("इस कार्रवाई के लिए फोन में उपयुक्त ऐप उपलब्ध नहीं है।", error)
    }
    return when (type) {
        "open_url" -> "वेबसाइट ब्राउज़र में खोली गई।"
        "dial_number" -> "Dialer खुला; कॉल अपने-आप नहीं की गई।"
        "compose_email" -> "Email composer खुला; ईमेल अपने-आप नहीं भेजा गया।"
        else -> "स्वीकृत कार्रवाई पूरी हुई।"
    }
}

internal fun postAgentJson(baseUrl: String, path: String, payload: JSONObject): JSONObject {
    require(path == "/v1/agent/generate-plan" || path == "/v1/agent/plan" || path == "/v1/agent/confirm") { "Unsupported Agent endpoint." }
    val clean = baseUrl.trim().trimEnd('/')
    val isDebugLoopback = BuildConfig.DEBUG &&
        AgentE2ETestConfig.backendUrl?.trim()?.trimEnd('/') == clean &&
        clean == "http://10.0.2.2:8080"
    require(isTrustedBackend(clean) || isDebugLoopback) { "केवल आधिकारिक QUANTUM AI backend स्वीकार है।" }
    val token = (if (isDebugLoopback) AgentE2ETestConfig.accessToken else AppSecurity.accessToken).orEmpty().trim()
    require(token.isNotBlank()) { "Private API Access Token सेटिंग्स में सेव करें।" }
    val connection = (URL(clean + path).openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"
        connectTimeout = 12000
        readTimeout = if (path == "/v1/agent/generate-plan") 40000 else 20000
        doOutput = true
        setRequestProperty("Content-Type", "application/json; charset=utf-8")
        setRequestProperty("Authorization", "Bearer " + token)
    }
    try {
        connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
        val code = connection.responseCode
        val stream = if (code in 200..299) connection.inputStream else connection.errorStream
        val body = BoundedInputReader.readText(stream, 64 * 1024, "Agent response is too large.")
        val json = runCatching { JSONObject(body) }.getOrElse {
            throw IllegalStateException("Backend ने अमान्य Agent response दिया (HTTP $code).")
        }
        if (code !in 200..299) {
            throw IllegalStateException("Agent API HTTP $code: " + json.optString("error", "अनुरोध अस्वीकार हुआ"))
        }
        return json
    } finally {
        connection.disconnect()
    }
}

internal fun askBackend(baseUrl: String, prompt: String, mimeType: String? = null, base64: String? = null): String {
    if (baseUrl.isBlank()) return "Private API Access Token सेटिंग्स में सेव करें।"
    return try {
        val clean = baseUrl.trim().trimEnd('/')
        if (!isTrustedBackend(clean)) return "सुरक्षा के लिए केवल आधिकारिक QUANTUM AI backend स्वीकार है।"
        val connection = (URL("$clean/v1/generate").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15000
            readTimeout = 65000
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            setRequestProperty("Authorization", "Bearer " + AppSecurity.accessToken)
        }
        val payload = JSONObject().put("prompt", prompt)
        if (!base64.isNullOrBlank() && !mimeType.isNullOrBlank()) {
            payload.put("mimeType", mimeType).put("base64", base64)
        }
        connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
        val code = connection.responseCode
        val stream = if (code in 200..299) connection.inputStream else connection.errorStream
        val body = BoundedInputReader.readText(stream, 2 * 1024 * 1024, "AI response is too large.")
        connection.disconnect()
        if (code !in 200..299) {
            val message = runCatching { JSONObject(body).optString("error") }.getOrDefault("")
            "Groq सेवा में त्रुटि (HTTP $code): ${message.ifBlank { body.take(180) }}"
        } else {
            val json = JSONObject(body)
            json.optString("text").ifBlank { json.optString("response").ifBlank { "सर्वर से उत्तर मिला, लेकिन टेक्स्ट नहीं मिला।" } }
        }
    } catch (e: Exception) {
        "QUANTUM AI सर्वर से कनेक्शन नहीं हो पाया: ${e.message ?: "नेटवर्क त्रुटि"}"
    }
}

