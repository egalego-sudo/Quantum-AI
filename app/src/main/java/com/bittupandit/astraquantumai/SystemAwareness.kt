package com.bittupandit.astraquantumai

/**
 * Self-knowledge questions are answered from the read-only SystemSnapshot,
 * not from model memory or the prompt. This keeps identity, model, module and
 * capability claims tied to verified runtime data.
 */
internal enum class SelfQuestion {
    CREATOR,
    IDENTITY,
    MODEL,
    BACKEND,
    MODULES,
    FEATURE_COUNT,
    LIMITS,
    CAPABILITIES
}

internal object SystemAwareness {
    private val creatorPatterns = listOf(
        Regex("किसने\\s+(बनाया|बनाई|विकसित|डिज़ाइन)"),
        Regex("निर्माता|रचयिता|क्रेडिट"),
        Regex("(?i)\\bwho\\s+(made|created|built|developed|designed)\\s+you\\b"),
        Regex("(?i)\\bcreator\\b|\\bauthor\\b|\\bmade\\s+by\\b")
    )
    private val identityPatterns = listOf(
        Regex("तुम\\s+कौन|आप\\s+कौन|तुम्हारी\\s+पहचान|अपना\\s+परिचय|अपनी\\s+पहचान|स्वयं\\s+का\\s+परिचय"),
        Regex("(?i)\\bwho\\s+are\\s+you\\b|\\bintroduce\\s+yourself\\b|\\byour\\s+identity\\b|\\bwhat\\s+are\\s+you\\b")
    )
    private val modelPatterns = listOf(
        Regex("कौन\\s*सा\\s*(मॉडल|model)|\\bमॉडल\\b|किस\\s+मॉडल"),
        Regex("(?i)\\bwhich\\s+(ai\\s+)?model\\b|\\byour\\s+model\\b|\\bmodel\\s+(id|name)\\b|\\bwhat\\s+model\\b")
    )
    private val backendPatterns = listOf(
        Regex("बैकएंड|बैक-एंड|सर्वर|सर्वर\\s+कहाँ"),
        Regex("(?i)\\bbackend\\b|\\bserver\\b|\\bapi\\s+endpoint\\b")
    )
    private val modulePatterns = listOf(
        Regex("मॉड्यूल|मौड्यूल"),
        Regex("(?i)\\bmodules?\\b")
    )
    private val featureCountPatterns = listOf(
        Regex("कितने\\s+(फीचर|फ़ीचर|सुविधा|सुविधाएँ|मॉड्यूल)"),
        Regex("(?i)\\bhow\\s+many\\s+(features?|modules?|capabilities)\\b")
    )
    private val limitsPatterns = listOf(
        Regex("सीमा|सीमाएँ|क्या\\s+नहीं\\s+कर\\s+सकते|कहाँ\\s+तक"),
        Regex("(?i)\\blimits?\\b|\\blimitations?\\b|\\bwhat\\s+can('?|no)t\\s+you\\s+do\\b|\\bcannot\\s+do\\b")
    )
    private val capabilityPatterns = listOf(
        Regex("क्षमता|क्या\\s+कर\\s+सकते|क्या\\s+कर\\s+सकती|सुविधाएँ\\s+क्या"),
        Regex("(?i)\\bcapabilit|\\bwhat\\s+can\\s+you\\s+do\\b|\\bwhat\\s+do\\s+you\\s+support\\b")
    )

    // Topic words alone (for example "backend" or "model") must not hijack a
    // general knowledge question. These kinds need a self-reference or an
    // explicit app word before the registry answers.
    private val selfReference = Regex(
        "(?i)\\b(you|your|yours|quantum|app|application|features?)\\b|तुम|आप|अपन|ऐप|क्वांटम|सक्रिय"
    )

    fun detect(rawQuestion: String): SelfQuestion? {
        val text = rawQuestion.trim()
        if (text.isEmpty()) return null
        val kind = when {
            creatorPatterns.any { it.containsMatchIn(text) } -> SelfQuestion.CREATOR
            identityPatterns.any { it.containsMatchIn(text) } -> SelfQuestion.IDENTITY
            modelPatterns.any { it.containsMatchIn(text) } -> SelfQuestion.MODEL
            backendPatterns.any { it.containsMatchIn(text) } -> SelfQuestion.BACKEND
            modulePatterns.any { it.containsMatchIn(text) } -> SelfQuestion.MODULES
            featureCountPatterns.any { it.containsMatchIn(text) } -> SelfQuestion.FEATURE_COUNT
            limitsPatterns.any { it.containsMatchIn(text) } -> SelfQuestion.LIMITS
            capabilityPatterns.any { it.containsMatchIn(text) } -> SelfQuestion.CAPABILITIES
            else -> null
        }
        if (kind == null || kind == SelfQuestion.CREATOR || kind == SelfQuestion.IDENTITY) return kind
        return if (selfReference.containsMatchIn(text)) kind else null
    }

    fun answer(question: SelfQuestion, snapshot: SystemSnapshot, language: AnswerLanguage): String =
        when (language) {
            AnswerLanguage.HINDI -> answerHindi(question, snapshot)
            AnswerLanguage.ENGLISH -> answerEnglish(question, snapshot)
        }

    private fun backendTextHindi(snapshot: SystemSnapshot): String = when (snapshot.backendReachable) {
        true -> "उपलब्ध (अंतिम सत्यापित health जाँच सफल)"
        false -> "उपलब्ध नहीं (अंतिम जाँच विफल)"
        null -> "अभी सत्यापित नहीं (इस सत्र में जाँच नहीं हुई)"
    }

    private fun backendTextEnglish(snapshot: SystemSnapshot): String = when (snapshot.backendReachable) {
        true -> "reachable (last health check succeeded)"
        false -> "unreachable (last check failed)"
        null -> "not verified yet (no check in this session)"
    }

    private fun activeList(snapshot: SystemSnapshot, language: AnswerLanguage): List<String> =
        snapshot.appModules().filter { it.status == CapabilityStatus.ACTIVE }
            .map { "${it.name(language)} = ${it.statusLabel(language)}" }

    private fun inactiveGrouped(snapshot: SystemSnapshot, language: AnswerLanguage): List<String> =
        CapabilityStatus.entries
            .filter { it != CapabilityStatus.ACTIVE }
            .mapNotNull { status ->
                val names = snapshot.appModules().filter { it.status == status }
                    .joinToString(", ") { it.name(language) }
                if (names.isBlank()) null else "${status.labelHi} (${names})"
            }

    private fun answerHindi(question: SelfQuestion, snapshot: SystemSnapshot): String {
        val active = activeList(snapshot, AnswerLanguage.HINDI)
        val chat = snapshot.chatModules()
        return when (question) {
            SelfQuestion.CREATOR ->
                "मुझे ${snapshot.creator} ने बनाया है — Creator by ${snapshot.creator}.\n\n" +
                    "✅ सत्यापित: ऐप का नाम ${snapshot.appName}, package ${snapshot.packageName}, version ${snapshot.versionName} (build ${snapshot.versionCode}).\n" +
                    "⚠️ अपुष्ट: मॉडल और backend की जानकारी अलग सवाल में System Registry से मिलती है।\n" +
                    "⛔ अनुपलब्ध: कोई ऐसा दावा नहीं जो registry में दर्ज न हो।\n" +
                    "सीमा: मैं registry बदल नहीं सकता; यह केवल पढ़ने योग्य जानकारी है।"

            SelfQuestion.IDENTITY ->
                "मैं ${snapshot.appName} हूँ। Creator by ${snapshot.creator}.\n\n" +
                    "✅ सत्यापित: package ${snapshot.packageName}, version ${snapshot.versionName} (build ${snapshot.versionCode}).\n" +
                    "✅ वर्तमान चैट: provider ${snapshot.provider}, text model ${snapshot.chatModel.ifBlank { "अज्ञात" }}.\n" +
                    "⚠️ अपुष्ट: ${if (snapshot.serverReportFetched) "server configuration report मिला, पर उसने live provider call नहीं किया।" else "server configuration report नहीं मिला।"}\n" +
                    "⛔ अनुपलब्ध: ${if (snapshot.visionModel.isBlank()) "vision मॉडल कॉन्फ़िगर नहीं।" else "vision उपलब्ध हो सकता है, पर इस सत्र में जाँचा नहीं।"}\n" +
                    "सीमा: मैं केवल इस चैट की नहीं, पूरे ऐप की जानकारी भी registry से दे सकता हूँ — दोनों अलग हैं।"

            SelfQuestion.MODEL ->
                "✅ वर्तमान चैट मॉडल: ${snapshot.chatModel.ifBlank { "अज्ञात" }} · provider ${snapshot.provider}.\n" +
                    "✅ Vision मॉडल: ${snapshot.visionModel.ifBlank { "कॉन्फ़िगर नहीं" }}.\n" +
                    "⚠️ अपुष्ट: ये provider के model identifiers हैं। QUANTUM AI के अपने प्रशिक्षित weights नहीं हैं।\n" +
                    "⛔ अनुपलब्ध: ${if (snapshot.serverReportFetched) "server ने model routing report दी है।" else "server routing report अभी नहीं मिली; यह जानकारी app configuration से है।"}\n" +
                    "सीमा: मॉडल बदलने का अधिकार इस मॉड्यूल को नहीं है।"

            SelfQuestion.BACKEND ->
                "✅ Backend: ${snapshot.backendUrl.ifBlank { "सेट नहीं" }} — ${backendTextHindi(snapshot)}.\n" +
                    "✅ Private API token: ${if (snapshot.tokenConfigured) "सेट है (मान नहीं दिखाया जाता)" else "सेट नहीं है"}.\n" +
                    "⚠️ अपुष्ट: ${if (snapshot.serverReportFetched) "server configuration report मिली, पर live AI उत्तर की जाँच इस उत्तर में नहीं हुई।" else "server configuration report नहीं मिली।"}\n" +
                    "⛔ अनुपलब्ध: backend बंद होने पर मैं इसे ONLINE नहीं कहूँगा।\n" +
                    "सीमा: कोई key, token या secret कभी नहीं दिखाया जाता।"

            SelfQuestion.MODULES -> {
                val chatLines = chat.joinToString("\n") { "• ${it.nameHi} = ${it.status.labelHi}" }
                val appLines = snapshot.appModules().joinToString("\n") { "• ${it.nameHi} = ${it.status.labelHi}" }
                "✅ सत्यापित — वर्तमान चैट मोड (${chat.size}):\n$chatLines\n\n" +
                    "✅ सत्यापित — पूरा QUANTUM AI ऐप (${snapshot.appModules().size} मॉड्यूल):\n$appLines\n\n" +
                    "⚠️ अपुष्ट: जिन मॉड्यूल का इस सत्र में संचालन दर्ज नहीं, वे CODE_ONLY या NOT_TESTED हैं।\n" +
                    "⛔ अनुपलब्ध: बंद या कॉन्फ़िगर-रहित मॉड्यूल अभी काम नहीं कर रहे।\n" +
                    "सीमा: यह सूची read-only registry से है; मैं इसे बदल नहीं सकता।"
            }

            SelfQuestion.FEATURE_COUNT ->
                "✅ सत्यापित: इस सत्र में ${snapshot.verifiedActiveCount} / ${snapshot.appModules().size} ऐप मॉड्यूल ACTIVE हैं।\n" +
                    "सक्रिय: ${if (active.isEmpty()) "कोई नहीं" else active.joinToString(", ")}\n" +
                    "⚠️ अपुष्ट / केवल कोड: ${inactiveGrouped(snapshot, AnswerLanguage.HINDI).joinToString("; ")}\n" +
                    "⛔ अनुपलब्ध: कॉन्फ़िगर न होने वाले मॉड्यूल गिनती में ACTIVE नहीं हैं।\n" +
                    "सीमा: केवल कोड होने से कोई फीचर ACTIVE नहीं माना जाता।"

            SelfQuestion.LIMITS ->
                "✅ सत्यापित सीमाएँ:\n" +
                    "• कोई सामान्य वेब ब्राउज़र नहीं; केवल bounded शोध स्रोत और दिए गए संदर्भ।\n" +
                    "• मैं फोन में अपने-आप कार्रवाई नहीं करता; पुष्टि के बाद Android UI खुलता है।\n" +
                    "• मैं registry या ऐप सेटिंग बदल नहीं सकता।\n" +
                    "• कोई secret, token या निजी डेटा नहीं दिखाता।\n" +
                    "⚠️ अपुष्ट: ${if (snapshot.backendReachable == true) "Backend उपलब्ध है, पर हर मॉडल उत्तर की सत्यता अलग जाँच नहीं हुई।" else "Backend उपलब्धता अभी सत्यापित नहीं; ऑनलाइन उत्तर अनुपलब्ध हो सकता है।"}\n" +
                    "⛔ अनुपलब्ध: ${if (snapshot.visionModel.isBlank()) "Vision मॉडल।" else "इस सत्र में vision और offline दोनों की live जाँच नहीं।"}\n" +
                    "सीमा: यह वर्तमान चैट की सीमा है, पूरे ऐप की जानकारी अलग है।"

            SelfQuestion.CAPABILITIES ->
                "✅ सत्यापित सक्रिय क्षमताएँ (इस सत्र में):\n" +
                    "${if (active.isEmpty()) "कोई ऐप मॉड्यूल ACTIVE नहीं" else active.joinToString("\n")}\n\n" +
                    "✅ वर्तमान चैट: ${snapshot.chatModel.ifBlank { "मॉडल अज्ञात" }} · provider ${snapshot.provider}; backend ${backendTextHindi(snapshot)}.\n" +
                    "⚠️ अपुष्ट (आंशिक/केवल कोड): ${inactiveGrouped(snapshot, AnswerLanguage.HINDI).joinToString("; ")}\n" +
                    "⛔ अनुपलब्ध: जो मॉड्यूल NOT_CONFIGURED या ERROR हैं।\n\n" +
                    EngineeringVerificationHistory.summaryHindi() + "\n\n" +
                    "सीमा: पूरे ऐप की क्षमताएँ इस चैट से ज़्यादा हैं, पर केवल सत्यापित स्थिति ही बताई जाती है।"
        }
    }

    private fun answerEnglish(question: SelfQuestion, snapshot: SystemSnapshot): String {
        val active = activeList(snapshot, AnswerLanguage.ENGLISH)
        val chat = snapshot.chatModules()
        return when (question) {
            SelfQuestion.CREATOR ->
                "I was created by ${snapshot.creator} — Creator by ${snapshot.creator}.\n\n" +
                    "✅ Verified: app ${snapshot.appName}, package ${snapshot.packageName}, version ${snapshot.versionName} (build ${snapshot.versionCode}).\n" +
                    "⚠️ Unverified: model and backend details come from the System Registry in a separate answer.\n" +
                    "⛔ Unavailable: no claim that is absent from the registry.\n" +
                    "Limit: I cannot change the registry; it is read-only."

            SelfQuestion.IDENTITY ->
                "I am ${snapshot.appName}. Creator by ${snapshot.creator}.\n\n" +
                    "✅ Verified: package ${snapshot.packageName}, version ${snapshot.versionName} (build ${snapshot.versionCode}).\n" +
                    "✅ Current chat: provider ${snapshot.provider}, text model ${snapshot.chatModel.ifBlank { "unknown" }}.\n" +
                    "⚠️ Unverified: ${if (snapshot.serverReportFetched) "a server configuration report was received, but it made no live provider call." else "no server configuration report was received."}\n" +
                    "⛔ Unavailable: ${if (snapshot.visionModel.isBlank()) "no vision model is configured." else "vision may work, but it was not checked in this session."}\n" +
                    "Limit: I separate this chat mode from the complete app."

            SelfQuestion.MODEL ->
                "✅ Current chat model: ${snapshot.chatModel.ifBlank { "unknown" }} · provider ${snapshot.provider}.\n" +
                    "✅ Vision model: ${snapshot.visionModel.ifBlank { "not configured" }}.\n" +
                    "⚠️ Unverified: these are provider model identifiers, not QUANTUM AI-owned trained weights.\n" +
                    "⛔ Unavailable: ${if (snapshot.serverReportFetched) "the server supplied its routing report." else "no server routing report yet; this comes from app configuration."}\n" +
                    "Limit: this module cannot change models."

            SelfQuestion.BACKEND ->
                "✅ Backend: ${snapshot.backendUrl.ifBlank { "not set" }} — ${backendTextEnglish(snapshot)}.\n" +
                    "✅ Private API token: ${if (snapshot.tokenConfigured) "configured (value is never shown)" else "not configured"}.\n" +
                    "⚠️ Unverified: ${if (snapshot.serverReportFetched) "a server configuration report was received; no live AI answer was checked in this answer." else "no server configuration report was received."}\n" +
                    "⛔ Unavailable: I will not call the backend ONLINE while it is down.\n" +
                    "Limit: no key, token or secret is ever shown."

            SelfQuestion.MODULES -> {
                val chatLines = chat.joinToString("\n") { "• ${it.nameEn} = ${it.status.labelEn}" }
                val appLines = snapshot.appModules().joinToString("\n") { "• ${it.nameEn} = ${it.status.labelEn}" }
                "✅ Verified — current chat mode (${chat.size}):\n$chatLines\n\n" +
                    "✅ Verified — complete QUANTUM AI app (${snapshot.appModules().size} modules):\n$appLines\n\n" +
                    "⚠️ Unverified: modules without a recorded run in this session are CODE_ONLY or NOT_TESTED.\n" +
                    "⛔ Unavailable: modules that are off or lack configuration are not working now.\n" +
                    "Limit: this list is read-only and cannot be changed here."
            }

            SelfQuestion.FEATURE_COUNT ->
                "✅ Verified: ${snapshot.verifiedActiveCount} of ${snapshot.appModules().size} app modules are ACTIVE in this session.\n" +
                    "Active: ${if (active.isEmpty()) "none" else active.joinToString(", ")}\n" +
                    "⚠️ Unverified / code only: ${inactiveGrouped(snapshot, AnswerLanguage.ENGLISH).joinToString("; ")}\n" +
                    "⛔ Unavailable: unconfigured modules are not counted as ACTIVE.\n" +
                    "Limit: code alone never counts as an active feature."

            SelfQuestion.LIMITS ->
                "✅ Verified limits:\n" +
                    "• No general web browser; only bounded research sources and supplied context.\n" +
                    "• I do not act on the phone by myself; Android UI opens only after your confirmation.\n" +
                    "• I cannot change the registry or app settings.\n" +
                    "• I do not show secrets, tokens or private data.\n" +
                    "⚠️ Unverified: ${if (snapshot.backendReachable == true) "the backend is reachable, but each model answer is not independently verified." else "backend availability is not verified now, so online answers may be unavailable."}\n" +
                    "⛔ Unavailable: ${if (snapshot.visionModel.isBlank()) "vision model." else "no live vision or offline check in this session."}\n" +
                    "Limit: these are current-chat limits; the complete app is different."

            SelfQuestion.CAPABILITIES ->
                "✅ Verified active capabilities (this session):\n" +
                    "${if (active.isEmpty()) "no app module is ACTIVE" else active.joinToString("\n")}\n\n" +
                    "✅ Current chat: ${snapshot.chatModel.ifBlank { "model unknown" }} · provider ${snapshot.provider}; backend ${backendTextEnglish(snapshot)}.\n" +
                    "⚠️ Unverified (partial / code only): ${inactiveGrouped(snapshot, AnswerLanguage.ENGLISH).joinToString("; ")}\n" +
                    "⛔ Unavailable: modules in NOT_CONFIGURED or ERROR.\n\n" +
                    EngineeringVerificationHistory.summaryEnglish() + "\n\n" +
                    "Limit: the complete app offers more than this chat, but only verified states are reported."
        }
    }
}
