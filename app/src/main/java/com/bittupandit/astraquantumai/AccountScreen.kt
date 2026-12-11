package com.bittupandit.astraquantumai

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.lifecycleScope
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

@Composable
internal fun AccountScreen(
    activity: MainActivity,
    backend: String,
    accessToken: String,
    onAccessTokenChanged: (String) -> Unit
) {
    val context = LocalContext.current
    val prefs = remember { securePreferences(context) }
    var email by remember { mutableStateOf(prefs.getString("account_email", "") ?: "") }
    var displayName by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var newPassword by remember { mutableStateOf("") }
    var role by remember { mutableStateOf("") }
    var userId by remember { mutableStateOf("") }
    var targetUserId by remember { mutableStateOf("") }
    var targetRole by remember { mutableStateOf("user") }
    var status by remember { mutableStateOf("Cloud account के लिए Supabase backend configuration आवश्यक है।") }
    var busy by remember { mutableStateOf(false) }
    var showDeleteConfirm by remember { mutableStateOf(false) }
    var refreshToken by remember { mutableStateOf(prefs.getString("account_refresh_token", "") ?: "") }

    fun saveSession(result: JSONObject) {
        val newAccess = result.optString("accessToken")
        val newRefresh = result.optString("refreshToken")
        val profile = result.optJSONObject("user")
        if (newAccess.isBlank() || newRefresh.isBlank() || profile == null) {
            status = "Account session response अधूरा है; sign-in दोबारा करें।"
            return
        }
        refreshToken = newRefresh
        email = profile.optString("email", email)
        role = profile.optString("role", "user")
        userId = profile.optString("id", "")
        prefs.edit()
            .putString("account_email", email)
            .putString("account_refresh_token", refreshToken)
            .commit()
        onAccessTokenChanged(newAccess)
        password = ""
        status = "Account सुरक्षित रूप से लॉगिन है · Role: $role"
    }

    fun runRequest(
        path: String,
        method: String,
        payload: JSONObject? = null,
        token: String = accessToken,
        onSuccess: (JSONObject) -> Unit
    ) {
        if (busy) return
        busy = true
        status = "Account अनुरोध चल रहा है…"
        activity.lifecycleScope.launch {
            try {
                val result = withContext(Dispatchers.IO) {
                    accountApiRequest(backend, path, method, payload, token)
                }
                onSuccess(result)
            } catch (error: Exception) {
                status = error.message ?: "Account अनुरोध विफल हुआ।"
            } finally {
                busy = false
            }
        }
    }

    fun clearSession(message: String) {
        refreshToken = ""
        role = ""
        userId = ""
        prefs.edit().remove("account_refresh_token").remove("account_email").commit()
        onAccessTokenChanged("")
        status = message
    }

    Column(
        Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("QUANTUM AI ACCOUNT & CLOUD DATABASE", color = white, fontSize = 18.sp, fontWeight = FontWeight.Bold)
        Text("Supabase Auth और PostgreSQL user profile. पासवर्ड QUANTUM AI में संग्रहित नहीं होता; email verification और recovery Supabase Auth संभालता है।", color = muted, fontSize = 11.sp)
        if (accessToken.count { it == '.' } != 2) {
            OutlinedTextField(email, { email = it }, Modifier.fillMaxWidth(), label = { Text("Email") }, singleLine = true)
            OutlinedTextField(displayName, { displayName = it }, Modifier.fillMaxWidth(), label = { Text("Display name") }, singleLine = true)
            OutlinedTextField(password, { password = it }, Modifier.fillMaxWidth(), label = { Text("Password · कम-से-कम 12 अक्षर") }, singleLine = true, visualTransformation = PasswordVisualTransformation())
            Button(enabled = !busy && email.isNotBlank() && password.length >= 12, onClick = {
                val body = JSONObject().put("email", email.trim()).put("password", password).put("displayName", displayName)
                runRequest("/v1/auth/signup", "POST", body, token = "") { result ->
                    if (result.optBoolean("needsEmailVerification")) {
                        status = "Verification email भेजी गई है। Email verify करने के बाद Login करें।"
                    } else saveSession(result)
                }
            }, modifier = Modifier.fillMaxWidth()) { Text("नया Account बनाएँ") }
            OutlinedButton(enabled = !busy && email.isNotBlank() && password.isNotBlank(), onClick = {
                val body = JSONObject().put("email", email.trim()).put("password", password)
                runRequest("/v1/auth/login", "POST", body, token = "") { saveSession(it) }
            }, modifier = Modifier.fillMaxWidth()) { Text("Login करें") }
            TextButton(enabled = !busy && email.isNotBlank(), onClick = {
                runRequest("/v1/auth/password-reset", "POST", JSONObject().put("email", email.trim()), token = "") {
                    status = "यदि इस email पर account है, तो password recovery instructions भेजी गई हैं।"
                }
            }) { Text("Password भूल गए? Recovery email भेजें", color = muted) }
        } else {
            Text("Account: $email", color = white, fontWeight = FontWeight.SemiBold)
            Text("Role: $role · User ID: $userId", color = mint, fontSize = 11.sp)
            Button(enabled = !busy, onClick = {
                runRequest("/v1/auth/me", "GET") { result ->
                    val profile = result.optJSONObject("user")
                    if (profile != null) {
                        email = profile.optString("email", email)
                        role = profile.optString("role", "user")
                        userId = profile.optString("id", userId)
                        status = "Account profile सत्यापित हुआ।"
                    } else status = "Profile response उपलब्ध नहीं है।"
                }
            }, modifier = Modifier.fillMaxWidth()) { Text("Account Profile जाँचें") }
            OutlinedButton(enabled = !busy && refreshToken.isNotBlank(), onClick = {
                runRequest("/v1/auth/refresh", "POST", JSONObject().put("refreshToken", refreshToken), token = "") { saveSession(it) }
            }, modifier = Modifier.fillMaxWidth()) { Text("Secure Session Refresh करें") }
            OutlinedTextField(newPassword, { newPassword = it }, Modifier.fillMaxWidth(), label = { Text("नया Password · कम-से-कम 12 अक्षर") }, singleLine = true, visualTransformation = PasswordVisualTransformation())
            Button(enabled = !busy && newPassword.length >= 12, onClick = {
                runRequest("/v1/auth/password", "POST", JSONObject().put("password", newPassword)) {
                    newPassword = ""
                    status = "Password update अनुरोध सफल हुआ।"
                }
            }, modifier = Modifier.fillMaxWidth()) { Text("Password बदलें") }
            OutlinedButton(enabled = !busy, onClick = {
                runRequest("/v1/auth/logout", "POST") { clearSession("Account से Logout हो गया।") }
            }, modifier = Modifier.fillMaxWidth()) { Text("Logout") }
            if (role == "admin") {
                HorizontalDivider(color = line)
                Text("ADMIN ROLE MANAGEMENT", color = mint, fontWeight = FontWeight.Bold)
                OutlinedTextField(targetUserId, { targetUserId = it }, Modifier.fillMaxWidth(), label = { Text("Target User UUID") }, singleLine = true)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(selected = targetRole == "user", onClick = { targetRole = "user" }, label = { Text("User") })
                    FilterChip(selected = targetRole == "admin", onClick = { targetRole = "admin" }, label = { Text("Admin") })
                }
                Button(enabled = !busy && targetUserId.isNotBlank(), onClick = {
                    runRequest("/v1/admin/users/$targetUserId/role", "POST", JSONObject().put("role", targetRole)) {
                        status = "Role update server द्वारा स्वीकार हुआ।"
                    }
                }, modifier = Modifier.fillMaxWidth()) { Text("Account Role बदलें") }
            }
            HorizontalDivider(color = line)
            TextButton(enabled = !busy, onClick = { showDeleteConfirm = true }) {
                Text("Account और Cloud Memory स्थायी रूप से मिटाएँ", color = Color(0xFFFF8A80))
            }
        }
        Text("स्थिति: $status", color = white, fontSize = 12.sp)
        Text("सुरक्षा: access/refresh token encrypted app storage में रखे जाते हैं। Service-role key कभी Android में नहीं जाती।", color = muted, fontSize = 10.sp)
    }

    if (showDeleteConfirm) {
        AlertDialog(
            onDismissRequest = { showDeleteConfirm = false },
            title = { Text("Account स्थायी रूप से हटाएँ?") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("इससे Supabase account, profile और उसी account की Cloud Memory मिट जाएगी। यह वापस नहीं किया जा सकता।")
                    OutlinedTextField(password, { password = it }, Modifier.fillMaxWidth(), label = { Text("Current password से पुष्टि करें") }, singleLine = true, visualTransformation = PasswordVisualTransformation())
                }
            },
            confirmButton = {
                TextButton(enabled = !busy && password.isNotBlank(), onClick = {
                    showDeleteConfirm = false
                    runRequest("/v1/auth/delete-account", "POST", JSONObject().put("password", password)) {
                        clearSession("Account और Cloud Memory हटाने का अनुरोध सफल हुआ।")
                        password = ""
                    }
                }) { Text("स्थायी रूप से हटाएँ", color = Color(0xFFFF8A80)) }
            },
            dismissButton = { TextButton(onClick = { showDeleteConfirm = false }) { Text("रद्द करें") } }
        )
    }
}

internal fun accountApiRequest(
    baseUrl: String,
    path: String,
    method: String,
    payload: JSONObject? = null,
    bearerToken: String = ""
): JSONObject {
    require(path.startsWith("/v1/auth/") || path.startsWith("/v1/admin/users/") || path == "/v1/memory" || path.startsWith("/v1/memory?") || path.startsWith("/v1/memory/")) { "Unsupported account endpoint." }
    val clean = baseUrl.trim().trimEnd('/')
    require(isTrustedBackend(clean)) { "केवल आधिकारिक QUANTUM AI backend स्वीकार है।" }
    val connection = (URL(clean + path).openConnection() as HttpURLConnection).apply {
        requestMethod = method
        connectTimeout = 12_000
        readTimeout = 20_000
        doOutput = method == "POST" || method == "PATCH"
        setRequestProperty("Accept", "application/json")
        setRequestProperty("Content-Type", "application/json; charset=utf-8")
        if (bearerToken.isNotBlank()) setRequestProperty("Authorization", "Bearer " + bearerToken)
    }
    try {
        if (connection.doOutput && payload != null) {
            connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
        }
        val code = connection.responseCode
        val stream = if (code in 200..299) connection.inputStream else connection.errorStream
        val body = BoundedInputReader.readText(stream, 1024 * 1024, "Account response is too large.")
        val json = if (body.isBlank()) JSONObject() else runCatching { JSONObject(body) }.getOrElse {
            throw IllegalStateException("Account API ने अमान्य JSON response दिया (HTTP $code).")
        }
        if (code !in 200..299) {
            throw IllegalStateException("Account API HTTP $code: " + json.optString("error", "अनुरोध अस्वीकार हुआ"))
        }
        return json
    } finally {
        connection.disconnect()
    }
}
