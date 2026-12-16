package com.bittupandit.astraquantumai

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private fun statusColor(status: CapabilityStatus): Color = when (status) {
    CapabilityStatus.ACTIVE -> Color(0xFF9BE7A8)
    CapabilityStatus.INACTIVE -> Color(0xFFE7D39B)
    CapabilityStatus.NOT_CONFIGURED -> Color(0xFFB4B4B4)
    CapabilityStatus.ERROR -> Color(0xFFFFB4AB)
    CapabilityStatus.NOT_TESTED -> Color(0xFF9BC7E7)
    CapabilityStatus.CODE_ONLY -> Color(0xFFD6B4E7)
}

/**
 * Read-only view of the same SystemSnapshot that answers self-knowledge
 * questions. It shows no secret and offers no control over any module.
 */
@Composable
internal fun ColumnScope.SystemStatusScreen(
    snapshot: SystemSnapshot?,
    refreshing: Boolean,
    onRefresh: () -> Unit
) {
    SimplePage(
        "QUANTUM AI SYSTEM REGISTRY",
        "यह जानकारी इंस्टॉल ऐप, सेव सुरक्षा सेटिंग, फोन की ऑफलाइन मॉडल फ़ाइल और backend की read-only रिपोर्ट से बनती है। यह स्क्रीन कुछ बदल नहीं सकती और कोई key या निजी डेटा नहीं दिखाती।"
    ) {
        if (snapshot == null) {
            Text("Registry लोड हो रही है…", color = muted, fontSize = 12.sp)
        } else {
            SystemSnapshotContent(snapshot, refreshing, onRefresh)
        }
        Text(
            "इस स्क्रीन में कोई बदलाव विकल्प नहीं है। Registry केवल पढ़ने योग्य है।",
            color = muted,
            fontSize = 11.sp
        )
    }
}

@Composable
private fun SystemSnapshotContent(
    snapshot: SystemSnapshot,
    refreshing: Boolean,
    onRefresh: () -> Unit
) {
    Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = Color(0xFF303030))
        ) {
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                Text("APP IDENTITY", color = muted, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                Text("${snapshot.appName} · Creator by ${snapshot.creator}", color = white, fontSize = 13.sp)
                Text("${snapshot.packageName} · ${snapshot.versionName} (build ${snapshot.versionCode})", color = muted, fontSize = 11.sp)
            }
        }
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = Color(0xFF303030))
        ) {
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                Text("CURRENT CHAT MODE", color = muted, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                Text("Provider: ${snapshot.provider}", color = white, fontSize = 12.sp)
                Text("Text model: ${snapshot.chatModel.ifBlank { "अज्ञात" }}", color = white, fontSize = 12.sp)
                Text("Vision model: ${snapshot.visionModel.ifBlank { "कॉन्फ़िगर नहीं" }}", color = white, fontSize = 12.sp)
                Text("Backend: ${snapshot.backendUrl.ifBlank { "सेट नहीं" }}", color = white, fontSize = 12.sp)
                Text(
                    when (snapshot.backendReachable) {
                        true -> "Backend स्थिति: पिछली health जाँच सफल"
                        false -> "Backend स्थिति: पिछली जाँच विफल"
                        null -> "Backend स्थिति: जाँच नहीं हुई"
                    },
                    color = when (snapshot.backendReachable) {
                        true -> statusColor(CapabilityStatus.ACTIVE)
                        false -> statusColor(CapabilityStatus.ERROR)
                        null -> statusColor(CapabilityStatus.NOT_TESTED)
                    },
                    fontSize = 12.sp
                )
                Text(
                    "Private API token: ${if (snapshot.tokenConfigured) "सेट है" else "सेट नहीं है"} · server report: ${if (snapshot.serverReportFetched) "मिली" else "नहीं मिली"}",
                    color = muted,
                    fontSize = 11.sp
                )
            }
        }
        CapabilityVerificationGuidance(snapshot)
        Text(
            "ACTIVE: ${snapshot.verifiedActiveCount} / ${snapshot.appModules().size} ऐप मॉड्यूल · कोड होने मात्र से ACTIVE नहीं माना जाता।",
            color = white,
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold
        )
        ModuleGroup("वर्तमान चैट मोड (CHAT)", snapshot.chatModules())
        ModuleGroup("पूरा QUANTUM AI ऐप (APP)", snapshot.appModules())
        EngineeringVerificationCard()
        Button(
            enabled = !refreshing,
            onClick = onRefresh,
            modifier = Modifier.fillMaxWidth(),
            colors = ButtonDefaults.buttonColors(containerColor = white, contentColor = ink)
        ) { Text(if (refreshing) "जाँच जारी…" else "System Registry फिर जाँचें", fontSize = 12.sp) }
}

@Composable
private fun ModuleGroup(title: String, modules: List<SystemModule>) {
    Text(title, color = white, fontSize = 12.sp, fontWeight = FontWeight.Bold)
    modules.forEach { module ->
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = Color(0xFF2C2C2C))
        ) {
            Column(Modifier.fillMaxWidth().padding(10.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(module.nameHi, color = white, fontSize = 12.sp)
                    Text(module.status.labelHi, color = statusColor(module.status), fontSize = 10.sp, fontWeight = FontWeight.Bold)
                }
                Text(module.noteHi, color = muted, fontSize = 10.sp)
            }
        }
    }
}


@Composable
private fun EngineeringVerificationCard() {
    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = Color(0xFF303030))
    ) {
        Column(
            Modifier.fillMaxWidth().padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            Text(
                "ENGINEERING VERIFICATION HISTORY",
                color = muted,
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold
            )
            Text(
                EngineeringVerificationHistory.fullHistoryHindi(),
                color = white,
                fontSize = 10.sp
            )
        }
    }
}


/**
 * Explains what each registry signal proves. Configuration and endpoint
 * reachability are deliberately not presented as a successful model test.
 */
@Composable
private fun CapabilityVerificationGuidance(snapshot: SystemSnapshot) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = Color(0xFF303030))
    ) {
        Column(
            Modifier.fillMaxWidth().padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Text(
                "CAPABILITY VERIFICATION · प्रमाण के साथ स्थिति",
                color = muted,
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold
            )
            Text(
                "यह Registry कॉन्फ़िगरेशन, ऐप की स्थानीय स्थिति और उपलब्ध runtime संकेत अलग-अलग दिखाती है। Provider का model identifier QUANTUM AI के अपने प्रशिक्षित weights होने का प्रमाण नहीं है।",
                color = white,
                fontSize = 11.sp
            )
            Text(
                "Server configuration report: ${if (snapshot.serverReportFetched) "प्राप्त" else "अभी प्राप्त नहीं"}",
                color = if (snapshot.serverReportFetched) statusColor(CapabilityStatus.ACTIVE) else statusColor(CapabilityStatus.NOT_TESTED),
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold
            )
            Text(
                "Backend health सफल होना केवल endpoint की पहुँच का प्रमाण है; इससे Text/Vision model inference अपने-आप सत्यापित नहीं होता।",
                color = muted,
                fontSize = 10.sp
            )
            Text(
                "ACTIVE = दर्ज runtime प्रमाण · CODE_ONLY = कोड मौजूद, runtime प्रमाण नहीं · NOT_TESTED = जाँच नहीं हुई · NOT_CONFIGURED = सेटअप अनुपस्थित · ERROR = जाँच विफल।",
                color = muted,
                fontSize = 10.sp
            )
            Text(
                "हर मॉड्यूल का अलग status और उपलब्ध विवरण नीचे दिए गए CHAT तथा APP समूहों में देखें। अपुष्ट क्षमता को PASS/ACTIVE नहीं माना जाएगा।",
                color = white,
                fontSize = 10.sp
            )
        }
    }
}
