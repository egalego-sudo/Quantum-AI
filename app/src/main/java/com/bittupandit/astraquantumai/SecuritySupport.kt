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



internal fun securePreferences(context: Context): SharedPreferences {
    val masterKey = MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
    val secure = EncryptedSharedPreferences.create(context, "quantum_private_secure", masterKey,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM)
    val legacy = context.getSharedPreferences("astra_private", Context.MODE_PRIVATE)
    migrateLegacyPreferences(secure, legacy)
    return secure
}
internal object AppSecurity { @Volatile var accessToken: String = "" }

/**
 * Debug-only instrumentation seam. It is inert in release builds and accepts
 * only the exact loopback endpoint configured by the Android E2E test.
 */
internal object AgentE2ETestConfig {
    @Volatile var backendUrl: String? = null
    @Volatile var accessToken: String? = null
    @Volatile var planText: String? = null

    fun clear() {
        backendUrl = null
        accessToken = null
        planText = null
    }
}

internal fun agentBackendUrl(defaultUrl: String): String =
    if (BuildConfig.DEBUG) AgentE2ETestConfig.backendUrl ?: defaultUrl else defaultUrl

@Composable
internal fun SecurityGate(message: String, onUnlock: () -> Unit) {
    Box(Modifier.fillMaxSize().background(ink), contentAlignment = Alignment.Center) {
        Column(Modifier.fillMaxWidth().padding(28.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Text("QUANTUM AI", color = white, fontSize = 24.sp, fontWeight = FontWeight.Black)
            Text("SECURITY LOCK", color = mint, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            Text(message, color = white, fontSize = 14.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
            Button(onClick = onUnlock) { Text("Fingerprint / Screen Lock से खोलें") }
            Text("Creator by Bittu Pandit", color = muted, fontSize = 11.sp)
        }
    }
}

