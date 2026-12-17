package com.bittupandit.astraquantumai

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Phase 1's HTTP bridge is deliberately restricted to the Android emulator's
 * local test backend. It must never point at the production Render service.
 */
internal object Phase1SandboxPolicy {
    const val BASE_URL = "http://10.0.2.2:8080"
    const val ENDPOINT_PATH = "/v1/phase1/execute"

    fun isAllowed(debugBuild: Boolean, baseUrl: String): Boolean {
        if (!debugBuild) return false
        val normalized = baseUrl.trim().trimEnd('/')
        return normalized == BASE_URL
    }
}

internal fun postPhase1SandboxJson(baseUrl: String, token: String, payload: JSONObject): JSONObject {
    require(Phase1SandboxPolicy.isAllowed(BuildConfig.DEBUG, baseUrl)) {
        "Phase 1 केवल Debug build के local Test Sandbox से जुड़ सकता है।"
    }
    val cleanToken = token.trim()
    require(PrivateApiTokenPolicy.isValid(cleanToken)) {
        "Sandbox के लिए वैध 64-character private test token दें।"
    }

    val connection = (URL(Phase1SandboxPolicy.BASE_URL + Phase1SandboxPolicy.ENDPOINT_PATH)
        .openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"
        connectTimeout = 5_000
        readTimeout = 10_000
        doOutput = true
        setRequestProperty("Content-Type", "application/json; charset=utf-8")
        setRequestProperty("Authorization", PrivateApiTokenPolicy.authorizationHeader(cleanToken))
    }
    try {
        connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
        val code = connection.responseCode
        val stream = if (code in 200..299) connection.inputStream else connection.errorStream
        val body = BoundedInputReader.readText(stream, 64 * 1024, "Phase 1 response is too large.")
        val json = runCatching { JSONObject(body) }.getOrElse {
            throw IllegalStateException("Sandbox ने अमान्य Phase 1 response दिया (HTTP $code).")
        }
        if (code !in 200..299) {
            throw IllegalStateException("Phase 1 Sandbox HTTP $code: " + json.optString("error", "अनुरोध अस्वीकार हुआ"))
        }
        require(json.optString("status") == "completed") {
            "Phase 1 Agent Engine ने कार्य पूरा होने की पुष्टि नहीं की।"
        }
        return json
    } finally {
        connection.disconnect()
    }
}
