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

// QUANTUM AI ChatGPT-inspired neutral charcoal palette.
internal const val TRUSTED_BACKEND_URL = "https://astraquantum-ai.onrender.com"

class MainActivity : FragmentActivity() {
    private var speechText by mutableStateOf("")
    private var pickedFile by mutableStateOf("")
    private var pickedMime by mutableStateOf("")
    private var pickedUri by mutableStateOf<Uri?>(null)
    private var speaking: TextToSpeech? = null
    private var voiceLanguage by mutableStateOf(VoiceLanguage.AUTO)
    private var deviceUnlocked by mutableStateOf(false)
    private var securityMessage by mutableStateOf("Fingerprint या फोन का Screen Lock सत्यापित करें।")
    private var needsUnlock = true
    private var promptInProgress = false
    private var authPrompt: BiometricPrompt? = null
    private var authPromptInfo: BiometricPrompt.PromptInfo? = null

    private fun isAppLockEnabled(): Boolean = getSharedPreferences("quantum_app_security", Context.MODE_PRIVATE).getBoolean("app_lock_enabled", true)

    private fun authenticateDevice() {
        if (!isAppLockEnabled()) {
            promptInProgress = false
            needsUnlock = false
            deviceUnlocked = true
            return
        }
        if (promptInProgress || deviceUnlocked) return
        val authenticators = BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.DEVICE_CREDENTIAL
        if (BiometricManager.from(this).canAuthenticate(authenticators) == BiometricManager.BIOMETRIC_SUCCESS) {
            val prompt = authPrompt
            val info = authPromptInfo
            if (prompt != null && info != null) {
                promptInProgress = true
                prompt.authenticate(info)
            }
        } else {
            securityMessage = "पहले फोन की Settings में Screen Lock (PIN / Pattern / Password) सेट करें।"
        }
    }

    override fun onStop() {
        super.onStop()
        if (!isChangingConfigurations && isAppLockEnabled()) {
            deviceUnlocked = false
            needsUnlock = true
        }
    }

    override fun onResume() {
        super.onResume()
        if (!isAppLockEnabled()) {
            deviceUnlocked = true
            needsUnlock = false
        } else if (needsUnlock && !promptInProgress) authenticateDevice()
    }

    private fun resolvedVoiceTag(): String =
        VoiceLanguage.resolve(voiceLanguage, Locale.getDefault().toLanguageTag())

    private fun applyVoiceLanguage() {
        val tts = speaking ?: return
        val requested = Locale.forLanguageTag(resolvedVoiceTag())
        val result = tts.setLanguage(requested)
        if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
            tts.setLanguage(Locale.forLanguageTag(VoiceLanguage.HINDI))
        }
    }

    private fun updateVoiceLanguage(preference: String) {
        voiceLanguage = VoiceLanguage.normalize(preference)
        getSharedPreferences("quantum_app_security", Context.MODE_PRIVATE).edit()
            .putString("voice_language", voiceLanguage).apply()
        applyVoiceLanguage()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        voiceLanguage = VoiceLanguage.normalize(
            getSharedPreferences("quantum_app_security", Context.MODE_PRIVATE)
                .getString("voice_language", null)
        )
        speaking = TextToSpeech(this) { status ->
            if (status == TextToSpeech.SUCCESS) applyVoiceLanguage()
        }
        val speechLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            if (result.resultCode == Activity.RESULT_OK) {
                speechText = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull().orEmpty()
            }
        }
        val fileLauncher = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
            uri?.let {
                contentResolver.takePersistableUriPermission(it, Intent.FLAG_GRANT_READ_URI_PERMISSION)
                pickedUri = it
                pickedFile = it.lastPathSegment ?: it.toString()
                pickedMime = contentResolver.getType(it) ?: "application/octet-stream"
            }
        }
        window.setFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE, android.view.WindowManager.LayoutParams.FLAG_SECURE)
        val authenticators = BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.DEVICE_CREDENTIAL
        authPrompt = BiometricPrompt(this, ContextCompat.getMainExecutor(this), object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                promptInProgress = false
                needsUnlock = false
                deviceUnlocked = true
                securityMessage = ""
            }
            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                promptInProgress = false
                deviceUnlocked = false
                needsUnlock = false
                securityMessage = errString.toString()
            }
            override fun onAuthenticationFailed() { securityMessage = "पहचान नहीं हुई। दोबारा प्रयास करें।" }
        })
        authPromptInfo = BiometricPrompt.PromptInfo.Builder()
            .setTitle("QUANTUM AI सुरक्षा लॉक")
            .setSubtitle("Fingerprint या फोन का PIN / Pattern / Password")
            .setAllowedAuthenticators(authenticators)
            .build()
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(
                primary = violet, onPrimary = ink, secondary = mint,
                tertiary = mint, background = ink, surface = charcoal,
                surfaceVariant = graphite, onSurface = white,
                onSurfaceVariant = muted, outline = line
            )) {
                if (deviceUnlocked) AstraApp(
                    activity = this,
                    speechText = speechText,
                    pickedFile = pickedFile,
                    pickedMime = pickedMime,
                    pickedUri = pickedUri,
                    onSpeak = { text -> speaking?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "astra_reply") },
                    voiceLanguage = voiceLanguage,
                    onVoiceLanguageChange = { preference -> updateVoiceLanguage(preference) },
                    onListen = {
                        val voiceTag = resolvedVoiceTag()
                        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                            putExtra(RecognizerIntent.EXTRA_LANGUAGE, voiceTag)
                            putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, voiceTag)
                            putExtra(RecognizerIntent.EXTRA_ONLY_RETURN_LANGUAGE_PREFERENCE, false)
                            putExtra(RecognizerIntent.EXTRA_PROMPT, VoiceLanguage.prompt(voiceLanguage, Locale.getDefault().toLanguageTag()))
                        }
                        try {
                            if (intent.resolveActivity(packageManager) != null) speechLauncher.launch(intent)
                            else Toast.makeText(this, "फोन में Speech Recognition सेवा उपलब्ध नहीं है।", Toast.LENGTH_LONG).show()
                        } catch (e: Exception) {
                            Toast.makeText(this, "Voice Search शुरू नहीं हो सका: " + (e.localizedMessage ?: "सेवा उपलब्ध नहीं"), Toast.LENGTH_LONG).show()
                        }
                    },
                    onPickFile = { fileLauncher.launch(arrayOf("image/jpeg", "image/png", "image/webp", "application/pdf")) }
                ) else SecurityGate(message = securityMessage, onUnlock = { authenticateDevice() })
            }
        }
        authenticateDevice()
    }

    override fun onDestroy() {
        speaking?.stop()
        speaking?.shutdown()
        super.onDestroy()
    }
}

