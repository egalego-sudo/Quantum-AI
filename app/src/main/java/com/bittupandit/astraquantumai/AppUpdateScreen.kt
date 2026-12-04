package com.bittupandit.astraquantumai

import android.content.Context
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.security.MessageDigest

@Composable
internal fun AppUpdateScreen() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var update by remember { mutableStateOf<AppUpdateRepository.AvailableUpdate?>(null) }
    var busy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("अपडेट जाँचने के लिए बटन दबाएँ।") }
    var readyFile by remember { mutableStateOf<java.io.File?>(null) }
    var deltaUsed by remember { mutableStateOf(false) }

    val apkPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            busy = true
            readyFile = null
            update = null
            status = "चुनी गई APK की package, version और signature जाँची जा रही है…"
            scope.launch {
                val result = withContext(Dispatchers.IO) {
                    runCatching { importAndVerifySelectedApk(context, uri) }
                }
                busy = false
                result.onSuccess { apk ->
                    readyFile = apk
                    deltaUsed = false
                    status = "आपकी APK सुरक्षित रूप से जाँची गई। Android installer खोलने के लिए नीचे दबाएँ।"
                }.onFailure { error ->
                    readyFile = null
                    status = "APK स्वीकार नहीं हुई: ${error.message ?: "फ़ाइल या सुरक्षा जाँच विफल"}"
                }
            }
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("SECURE APP UPDATER", color = Color(0xFFECECEC), fontSize = 16.sp, fontWeight = FontWeight.Bold)
        Text(
            "अपडेट जाँचने के बाद ऐप आपके मौजूदा APK का SHA-256 मिलाएगा। मेल होने पर केवल बदलाव वाला पैच डाउनलोड होगा। मेल न होने पर ही पूरा APK चुना जाएगा।",
            color = Color(0xFFB4B4B4), fontSize = 12.sp
        )
        Card(modifier = Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = Color(0xFF303030))) {
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(status, color = Color(0xFFECECEC), fontSize = 12.sp)
                if (busy) CircularProgressIndicator(color = Color(0xFFD6D6D6))
                Button(
                    onClick = { apkPicker.launch(arrayOf("application/vnd.android.package-archive", "application/octet-stream", "*/*")) },
                    enabled = !busy,
                    modifier = Modifier.fillMaxWidth()
                ) { Text("PHONE से APK चुनें") }
                Button(
                    onClick = {
                        busy = true
                        readyFile = null
                        status = "GitHub से उपलब्ध अपडेट और डिजिटल हस्ताक्षर जाँचे जा रहे हैं…"
                        scope.launch {
                            val result = withContext(Dispatchers.IO) {
                                runCatching { AppUpdateRepository.check(context) }
                            }
                            busy = false
                            result.onSuccess {
                                update = it
                                status = buildString {
                                    append("अपडेट उपलब्ध: ${it.versionName} (Build ${it.versionCode})\n")
                                    if (it.deltaCompatible) {
                                        append("✓ आपका इंस्टॉल किया APK पैच के आधार से मेल खाता है।\n")
                                        append("डाउनलोड होगा: छोटा पैच (${formatBytes(it.patchSizeBytes)})")
                                    } else {
                                        append("आपका इंस्टॉल किया APK इस पैच के आधार से मेल नहीं खाता।\n")
                                        append("डाउनलोड होगा: पूरा APK (${formatBytes(it.apkSizeBytes)})")
                                    }
                                }
                            }.onFailure {
                                update = null
                                status = "अपडेट उपलब्ध नहीं या जाँच विफल: ${it.message ?: "अज्ञात त्रुटि"}"
                            }
                        }
                    },
                    enabled = !busy,
                    modifier = Modifier.fillMaxWidth()
                ) { Text("CHECK FOR UPDATE") }

                update?.let { available ->
                    Text(
                        if (available.deltaCompatible) "चुना गया अपडेट: छोटा पैच • ${formatBytes(available.patchSizeBytes)}"
                        else "चुना गया अपडेट: पूरा APK • ${formatBytes(available.apkSizeBytes)}",
                        color = Color(0xFFECECEC), fontSize = 13.sp, fontWeight = FontWeight.Bold
                    )
                    Button(
                        onClick = {
                            busy = true
                            status = "सही पैच/APK डाउनलोड और सत्यापित किया जा रहा है…"
                            scope.launch {
                                val result = withContext(Dispatchers.IO) {
                                    runCatching { AppUpdateRepository.prepare(context, available) }
                                }
                                busy = false
                                result.onSuccess {
                                    readyFile = it.apk
                                    deltaUsed = it.isDelta
                                    status = if (it.isDelta) {
                                        "छोटा डेल्टा पैच सफलतापूर्वक जाँचा गया। Android इंस्टॉलर खोलने के लिए नीचे दबाएँ।"
                                    } else {
                                        "पूरा APK सफलतापूर्वक जाँचा गया। Android इंस्टॉलर खोलने के लिए नीचे दबाएँ।"
                                    }
                                }.onFailure {
                                    readyFile = null
                                    status = "अपडेट रोक दिया गया: ${it.message ?: "सुरक्षा जाँच विफल"}"
                                }
                            }
                        },
                        enabled = !busy,
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("DOWNLOAD & VERIFY UPDATE") }
                }

                readyFile?.let { apk ->
                    Text(
                        if (deltaUsed) "डाउनलोड: डेल्टा पैच" else "डाउनलोड: पूरा APK",
                        color = Color(0xFFD6D6D6), fontSize = 11.sp
                    )
                    Button(
                        onClick = { openAndroidInstaller(context, apk) },
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("OPEN ANDROID INSTALLER") }
                    Text(
                        "इंस्टॉल Android की सिस्टम स्क्रीन पर आपकी अनुमति से ही होगा। QUANTUM AI अपने-आप ऐप को बदल नहीं सकता।",
                        color = Color(0xFFB4B4B4), fontSize = 11.sp
                    )
                }
            }
        }
        AppBuildInfoScreen()
    }
}

private fun formatBytes(bytes: Long): String {
    if (bytes <= 0L) return "आकार उपलब्ध नहीं"
    val mb = bytes / (1024.0 * 1024.0)
    return String.format(java.util.Locale.US, "%.2f MB", mb)
}

private fun openAndroidInstaller(context: Context, apk: java.io.File) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
        !context.packageManager.canRequestPackageInstalls()
    ) {
        val settings = Intent(
            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:${context.packageName}")
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(settings)
        return
    }
    val uri = FileProvider.getUriForFile(
        context,
        "${context.packageName}.fileprovider",
        apk
    )
    val installIntent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(uri, "application/vnd.android.package-archive")
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    context.startActivity(installIntent)
}

private fun importAndVerifySelectedApk(context: Context, uri: Uri): File {
    val resolver = context.contentResolver
    val displayName = resolver.query(uri, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)
        ?.use { cursor -> if (cursor.moveToFirst()) cursor.getString(0) else null }
        ?: uri.lastPathSegment.orEmpty()
    check(displayName.substringBefore('?').endsWith(".apk", ignoreCase = true)) {
        "चुनी गई फ़ाइल का नाम .apk से समाप्त होना चाहिए।"
    }

    val directory = File(context.cacheDir, "updates")
    check(directory.exists() || directory.mkdirs()) { "APK के लिए cache folder नहीं बन पाया।" }
    val target = File(directory, "manual-selected.apk")
    val temporary = File(directory, "manual-selected.apk.part")
    temporary.delete()
    try {
        resolver.openInputStream(uri)?.use { input ->
            temporary.outputStream().buffered().use { output ->
                val buffer = ByteArray(64 * 1024)
                var total = 0L
                while (true) {
                    val count = input.read(buffer)
                    if (count < 0) break
                    total += count
                    check(total <= 150L * 1024 * 1024) { "APK 150 MB की सुरक्षित सीमा से बड़ी है।" }
                    output.write(buffer, 0, count)
                }
            }
        } ?: error("चुनी गई APK पढ़ी नहीं जा सकी।")
        check(temporary.length() > 0L) { "चुनी गई APK खाली है।" }

        val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            PackageManager.GET_SIGNING_CERTIFICATES
        } else {
            @Suppress("DEPRECATION")
            PackageManager.GET_SIGNATURES
        }
        val candidate = context.packageManager.getPackageArchiveInfo(temporary.absolutePath, flags)
            ?: error("Android इस फ़ाइल को वैध APK के रूप में नहीं पढ़ सका।")
        check(candidate.packageName == context.packageName) {
            "यह APK किसी दूसरे ऐप की है; केवल QUANTUM AI का package स्वीकार है।"
        }
        val installed = context.packageManager.getPackageInfo(context.packageName, flags)
        val candidateVersion = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) candidate.longVersionCode else @Suppress("DEPRECATION") candidate.versionCode.toLong()
        val installedVersion = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) installed.longVersionCode else @Suppress("DEPRECATION") installed.versionCode.toLong()
        check(candidateVersion > installedVersion) {
            "इस APK का version installed app से नया होना चाहिए। चुना गया: $candidateVersion, installed: $installedVersion."
        }
        fun signerDigests(info: PackageInfo): Set<String> {
            val signatures = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                info.signingInfo?.apkContentsSigners
            } else {
                @Suppress("DEPRECATION")
                info.signatures
            } ?: emptyArray()
            return signatures.map { signature ->
                MessageDigest.getInstance("SHA-256").digest(signature.toByteArray())
                    .joinToString("") { byte -> "%02x".format(byte) }
            }.toSet()
        }
        check(signerDigests(candidate).isNotEmpty() && signerDigests(candidate) == signerDigests(installed)) {
            "APK का signing certificate installed QUANTUM AI से मेल नहीं खाता।"
        }
        if (target.exists()) check(target.delete()) { "पुरानी चुनी गई APK हटाई नहीं जा सकी।" }
        check(temporary.renameTo(target)) { "जाँची गई APK cache में सुरक्षित नहीं हो सकी।" }
        return target
    } catch (error: Exception) {
        temporary.delete()
        throw error
    }
}
