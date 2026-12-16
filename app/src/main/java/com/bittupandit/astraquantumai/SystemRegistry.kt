package com.bittupandit.astraquantumai

/**
 * Read-only QUANTUM AI system registry.
 *
 * Every value here comes from the installed app, the saved runtime flags or a
 * real health/configuration check. The registry never holds a secret, never
 * changes a module, and never upgrades CODE_ONLY to ACTIVE without runtime
 * evidence. Unit-testable: no Android imports.
 */

internal enum class CapabilityStatus {
    ACTIVE,
    INACTIVE,
    NOT_CONFIGURED,
    ERROR,
    NOT_TESTED,
    CODE_ONLY;

    val labelHi: String
        get() = when (this) {
            ACTIVE -> "सक्रिय"
            INACTIVE -> "बंद"
            NOT_CONFIGURED -> "कॉन्फ़िगर नहीं"
            ERROR -> "त्रुटि"
            NOT_TESTED -> "परीक्षण नहीं"
            CODE_ONLY -> "केवल कोड"
        }

    val labelEn: String
        get() = when (this) {
            ACTIVE -> "ACTIVE"
            INACTIVE -> "INACTIVE"
            NOT_CONFIGURED -> "NOT_CONFIGURED"
            ERROR -> "ERROR"
            NOT_TESTED -> "NOT_TESTED"
            CODE_ONLY -> "CODE_ONLY"
        }
}

internal enum class CapabilityScope {
    /** Applies only to the chat session that is open now. */
    CHAT,
    /** Belongs to the complete QUANTUM AI Android app. */
    APP
}

internal enum class AnswerLanguage {
    HINDI,
    ENGLISH;

    companion object {
        private val devanagari = Regex("[\\u0900-\\u097F]")

        fun forText(text: String): AnswerLanguage =
            if (devanagari.containsMatchIn(text)) HINDI else ENGLISH
    }
}

internal data class SystemModule(
    val id: String,
    val nameHi: String,
    val nameEn: String,
    val scope: CapabilityScope,
    val status: CapabilityStatus,
    val noteHi: String,
    val noteEn: String
) {
    fun name(language: AnswerLanguage): String =
        if (language == AnswerLanguage.HINDI) nameHi else nameEn

    fun note(language: AnswerLanguage): String =
        if (language == AnswerLanguage.HINDI) noteHi else noteEn

    fun statusLabel(language: AnswerLanguage): String =
        if (language == AnswerLanguage.HINDI) status.labelHi else status.labelEn
}

/** JSON-free view of `GET /v1/system`; values are configuration, not secrets. */
internal data class BackendSystemReport(
    val provider: String,
    val chatModel: String,
    val visionModel: String,
    val capabilityStatus: Map<String, String>,
    val fetched: Boolean
) {
    fun statusOf(id: String): String? = capabilityStatus[id]

    companion object {
        val NONE = BackendSystemReport("", "", "", emptyMap(), fetched = false)
    }
}

internal data class RuntimeFacts(
    val packageName: String,
    val versionName: String,
    val versionCode: Long,
    val appName: String = "QUANTUM AI",
    val creator: String = "Bittu Pandit",
    val provider: String = "Groq",
    val chatModel: String = "",
    val visionModel: String = "",
    val backendUrl: String = "",
    val tokenConfigured: Boolean = false,
    val backendReachable: Boolean? = null,
    /** True only after this app session receives a successful non-vision text inference response. */
    val onlineInferenceVerified: Boolean = false,
    val backendReport: BackendSystemReport = BackendSystemReport.NONE,
    val offlineModelInstalled: Boolean = false,
    val offlineEngineReady: Boolean = false,
    val offlineError: Boolean = false,
    val voiceAvailable: Boolean? = null,
    val voiceLanguage: String = "",
    val memoryCount: Int = 0,
    val projectCount: Int = 0,
    val chatTurns: Int = 0,
    val cloudMemoryOptIn: Boolean = false,
    val signedIn: Boolean = false,
    val appLockEnabled: Boolean = true,
    val deepResearchEnabled: Boolean = false,
    val fileAnalyzedInThisChat: Boolean = false,
    val appLockAvailable: Boolean = true
)

internal data class SystemSnapshot(
    val appName: String,
    val creator: String,
    val packageName: String,
    val versionName: String,
    val versionCode: Long,
    val provider: String,
    val chatModel: String,
    val visionModel: String,
    val backendUrl: String,
    val backendReachable: Boolean?,
    val tokenConfigured: Boolean,
    val serverReportFetched: Boolean,
    val modules: List<SystemModule>
) {
    fun module(id: String): SystemModule? = modules.firstOrNull { it.id == id }

    fun appModules(): List<SystemModule> = modules.filter { it.scope == CapabilityScope.APP }

    fun chatModules(): List<SystemModule> = modules.filter { it.scope == CapabilityScope.CHAT }

    fun count(status: CapabilityStatus, scope: CapabilityScope = CapabilityScope.APP): Int =
        modules.count { it.scope == scope && it.status == status }

    val verifiedActiveCount: Int get() = count(CapabilityStatus.ACTIVE)

    /**
     * Compact, secret-free block appended to every model request. The backend
     * prompt names this block as the authoritative runtime source.
     */
    fun promptBlock(language: AnswerLanguage): String {
        val reach = when (backendReachable) {
            true -> "reachable"
            false -> "unreachable"
            null -> "not checked"
        }
        val lines = mutableListOf(
            "QUANTUM AI SYSTEM KNOWLEDGE (read-only runtime snapshot; authoritative)",
            "app=$appName | creator=$creator | package=$packageName | version=$versionName ($versionCode)",
            "current_chat_mode: provider=$provider | text_model=${chatModel.ifBlank { "unknown" }} | vision_model=${visionModel.ifBlank { "not configured" }}",
            "backend: host=$backendUrl | $reach | api_token=${if (tokenConfigured) "configured" else "missing"}",
            "whole_android_app_modules (${modules.size}):"
        )
        modules.forEach { module ->
            val scope = if (module.scope == CapabilityScope.CHAT) "chat" else "app"
            lines.add("- ${module.nameEn} [$scope] = ${module.status.name} — ${module.noteEn}")
        }
        lines.add("verified_active_app_modules=${verifiedActiveCount} of ${appModules().size}")
        lines.add(
            "RULES: Answer identity, model, backend, module, capability and feature-count questions only from this block. " +
                "Describe CODE_ONLY as code that exists but is not proven active. Never call a non-ACTIVE module active. " +
                "Keep current-chat limits separate from whole-app limits. This block contains no secret and you must not invent one. " +
                "If a value is unknown, say it is unknown."
        )
        if (language == AnswerLanguage.HINDI) {
            lines.add("उत्तर उपयोगकर्ता की भाषा (हिंदी) में दें और सत्यापित, अपुष्ट तथा अनुपलब्ध जानकारी अलग-अलग लिखें।")
        }
        return lines.joinToString("\n")
    }
}

internal object SystemRegistry {
    const val CREATOR = "Bittu Pandit"
    const val APP_NAME = "QUANTUM AI"

    private fun module(
        id: String,
        hi: String,
        en: String,
        scope: CapabilityScope,
        status: CapabilityStatus,
        noteHi: String,
        noteEn: String
    ) = SystemModule(id, hi, en, scope, status, noteHi, noteEn)

    fun build(facts: RuntimeFacts): SystemSnapshot {
        val provider = facts.backendReport.provider.ifBlank { facts.provider }
        val chatModel = facts.backendReport.chatModel.ifBlank { facts.chatModel }
        val visionModel = facts.backendReport.visionModel.ifBlank { facts.visionModel }
        val serverTextStatus = facts.backendReport.statusOf("text_chat")
        val serverVisionStatus = facts.backendReport.statusOf("vision_image_analysis")

        val onlineStatus: CapabilityStatus = when {
            !facts.tokenConfigured -> CapabilityStatus.NOT_CONFIGURED
            serverTextStatus == CapabilityStatus.NOT_CONFIGURED.name -> CapabilityStatus.NOT_CONFIGURED
            facts.onlineInferenceVerified -> CapabilityStatus.ACTIVE
            facts.backendReachable == false -> CapabilityStatus.ERROR
            else -> CapabilityStatus.NOT_TESTED
        }
        val onlineNote = when (onlineStatus) {
            CapabilityStatus.ACTIVE -> "पिछले सत्यापित backend उत्तर से पुष्टि हुई।" to "Confirmed by a successful backend response."
            CapabilityStatus.ERROR -> "Backend पहुँच से बाहर या उत्तर विफल रहा।" to "Backend unreachable or the last response failed."
            CapabilityStatus.NOT_CONFIGURED -> "Private API token या server AI key सेट नहीं है।" to "Private API token or server AI credential is not configured."
            else -> "इस सत्र में अभी सफल उत्तर नहीं मिला।" to "No successful response in this session yet."
        }

        val visionStatus: CapabilityStatus = when {
            visionModel.isBlank() -> CapabilityStatus.NOT_CONFIGURED
            serverVisionStatus == CapabilityStatus.NOT_CONFIGURED.name -> CapabilityStatus.NOT_CONFIGURED
            onlineStatus == CapabilityStatus.ACTIVE -> CapabilityStatus.NOT_TESTED
            onlineStatus == CapabilityStatus.ERROR -> CapabilityStatus.ERROR
            else -> CapabilityStatus.NOT_TESTED
        }
        val visionNote = when (visionStatus) {
            CapabilityStatus.NOT_CONFIGURED -> "Vision मॉडल कॉन्फ़िगर नहीं है।" to "No vision model is configured."
            CapabilityStatus.ERROR -> "Online सेवा उपलब्ध नहीं, इसलिए vision भी उपलब्ध नहीं।" to "The online service is unavailable, so vision is unavailable."
            else -> "मॉडल कॉन्फ़िगर है; इस सत्र में फोटो जाँच दर्ज नहीं है।" to "Model configured; no image check recorded in this session."
        }

        val offlineStatus = when {
            facts.offlineError -> CapabilityStatus.ERROR
            facts.offlineEngineReady -> CapabilityStatus.ACTIVE
            facts.offlineModelInstalled -> CapabilityStatus.INACTIVE
            else -> CapabilityStatus.NOT_CONFIGURED
        }
        val offlineNote = when (offlineStatus) {
            CapabilityStatus.ACTIVE -> "फोन पर मॉडल लोड और उत्तर देने को तैयार।" to "On-device model loaded and ready to answer."
            CapabilityStatus.INACTIVE -> "मॉडल फोन में है, लेकिन इस सत्र में शुरू नहीं हुआ।" to "Model is on the phone but not started in this session."
            CapabilityStatus.ERROR -> "मॉडल शुरू करने में त्रुटि दर्ज हुई।" to "An offline model start error was recorded."
            else -> "Offline मॉडल डाउनलोड नहीं हुआ।" to "The offline model is not downloaded."
        }

        val voiceStatus = when (facts.voiceAvailable) {
            true -> CapabilityStatus.ACTIVE
            false -> CapabilityStatus.ERROR
            null -> CapabilityStatus.NOT_TESTED
        }
        val voiceNote = when (voiceStatus) {
            CapabilityStatus.ACTIVE -> "आवाज़ पहचान और सुनाना उपलब्ध।" to "Speech input and text-to-speech are available."
            CapabilityStatus.ERROR -> "फोन में आवाज़ सुविधा उपलब्ध नहीं।" to "Speech services are unavailable on this phone."
            else -> "अभी जाँच नहीं हुई।" to "Not checked yet."
        }

        val memoryStatus =
            if (facts.memoryCount > 0) CapabilityStatus.ACTIVE else CapabilityStatus.INACTIVE
        val projectStatus =
            if (facts.projectCount > 0) CapabilityStatus.ACTIVE else CapabilityStatus.INACTIVE

        val cloudStatus = when {
            facts.signedIn && facts.cloudMemoryOptIn -> CapabilityStatus.ACTIVE
            facts.signedIn -> CapabilityStatus.INACTIVE
            else -> CapabilityStatus.NOT_CONFIGURED
        }

        val updateStatus = when (facts.backendReachable) {
            true -> CapabilityStatus.NOT_TESTED
            false -> CapabilityStatus.ERROR
            null -> CapabilityStatus.NOT_TESTED
        }

        val modules = listOf(
            module("chat.online_ai", "ऑनलाइन AI चैट", "Online AI Chat", CapabilityScope.CHAT, onlineStatus, onlineNote.first, onlineNote.second),
            module("chat.vision", "चैट में फोटो विश्लेषण", "Chat Vision", CapabilityScope.CHAT, visionStatus, visionNote.first, visionNote.second),
            module(
                "chat.deep_research", "डीप रिसर्च मोड", "Deep Research Mode", CapabilityScope.CHAT,
                if (facts.deepResearchEnabled) CapabilityStatus.ACTIVE else CapabilityStatus.INACTIVE,
                if (facts.deepResearchEnabled) "इस चैट में चालू है।" else "उपलब्ध है, इस चैट में बंद है।",
                if (facts.deepResearchEnabled) "Enabled for this chat." else "Available but disabled in this chat."
            ),
            module(
                "chat.history_context", "चैट इतिहास संदर्भ", "Chat History Context", CapabilityScope.CHAT,
                if (facts.chatTurns > 0) CapabilityStatus.ACTIVE else CapabilityStatus.INACTIVE,
                if (facts.chatTurns > 0) "${facts.chatTurns} चैट पंक्तियाँ उपलब्ध।" else "इस सत्र में चैट इतिहास खाली है।",
                if (facts.chatTurns > 0) "${facts.chatTurns} chat lines available." else "Chat history is empty in this session."
            ),
            module(
                "app.backend", "Backend कनेक्शन", "Backend Connection", CapabilityScope.APP,
                when (facts.backendReachable) {
                    true -> CapabilityStatus.ACTIVE
                    false -> CapabilityStatus.ERROR
                    null -> CapabilityStatus.NOT_TESTED
                },
                when (facts.backendReachable) {
                    true -> "अंतिम health जाँच सफल रही।"
                    false -> "अंतिम जाँच विफल रही।"
                    null -> "इस सत्र में health जाँच नहीं हुई।"
                },
                when (facts.backendReachable) {
                    true -> "The last health check succeeded."
                    false -> "The last check failed."
                    null -> "No health check in this session."
                }
            ),
            module("app.offline_ai", "ऑफलाइन AI", "Offline AI", CapabilityScope.APP, offlineStatus, offlineNote.first, offlineNote.second),
            module("app.voice", "आवाज़", "Voice", CapabilityScope.APP, voiceStatus, voiceNote.first, voiceNote.second),
            module(
                "app.files", "फ़ाइल विश्लेषण", "File Analysis", CapabilityScope.APP,
                if (facts.fileAnalyzedInThisChat) CapabilityStatus.ACTIVE else CapabilityStatus.CODE_ONLY,
                if (facts.fileAnalyzedInThisChat) "इस सत्र में फ़ाइल विश्लेषण चला।" else "कोड मौजूद है; इस सत्र में सफल फ़ाइल विश्लेषण दर्ज नहीं।",
                if (facts.fileAnalyzedInThisChat) "File analysis ran in this session." else "Code exists; no successful file analysis is recorded in this session."
            ),
            module(
                "app.memory", "निजी मेमोरी", "Personal Memory", CapabilityScope.APP, memoryStatus,
                if (memoryStatus == CapabilityStatus.ACTIVE) "${facts.memoryCount} नोट सुरक्षित हैं।" else "कोई नोट सुरक्षित नहीं है।",
                if (memoryStatus == CapabilityStatus.ACTIVE) "${facts.memoryCount} saved notes." else "No saved notes."
            ),
            module(
                "app.projects", "प्रोजेक्ट्स", "Projects", CapabilityScope.APP, projectStatus,
                if (projectStatus == CapabilityStatus.ACTIVE) "प्रोजेक्ट नोट सुरक्षित हैं।" else "कोई प्रोजेक्ट नोट नहीं है।",
                if (projectStatus == CapabilityStatus.ACTIVE) "Project notes are saved." else "No project notes are saved."
            ),
            module(
                "app.cloud_memory", "क्लाउड मेमोरी", "Cloud Memory", CapabilityScope.APP, cloudStatus,
                when (cloudStatus) {
                    CapabilityStatus.ACTIVE -> "लॉगिन और opt-in दोनों चालू हैं।"
                    CapabilityStatus.INACTIVE -> "लॉगिन है, पर opt-in बंद है।"
                    else -> "लॉगिन नहीं है; क्लाउड मेमोरी उपलब्ध नहीं।"
                },
                when (cloudStatus) {
                    CapabilityStatus.ACTIVE -> "Signed in with an explicit opt-in."
                    CapabilityStatus.INACTIVE -> "Signed in, but the opt-in is off."
                    else -> "Not signed in; cloud memory is not available."
                }
            ),
            module(
                "app.account", "QUANTUM AI खाता", "QUANTUM AI Account", CapabilityScope.APP,
                if (facts.signedIn) CapabilityStatus.ACTIVE else CapabilityStatus.NOT_CONFIGURED,
                if (facts.signedIn) "खाता लॉगिन है।" else "खाता लॉगिन नहीं है।",
                if (facts.signedIn) "An account is signed in." else "No account is signed in."
            ),
            module(
                "app.app_lock", "ऐप लॉक", "App Lock", CapabilityScope.APP,
                when {
                    !facts.appLockAvailable -> CapabilityStatus.NOT_CONFIGURED
                    facts.appLockEnabled -> CapabilityStatus.ACTIVE
                    else -> CapabilityStatus.INACTIVE
                },
                when {
                    !facts.appLockAvailable -> "फोन में screen lock सेट नहीं है।"
                    facts.appLockEnabled -> "ऐप लॉक चालू है।"
                    else -> "ऐप लॉक उपलब्ध है, पर बंद है।"
                },
                when {
                    !facts.appLockAvailable -> "No screen lock is set on the phone."
                    facts.appLockEnabled -> "App Lock is on."
                    else -> "App Lock is available but off."
                }
            ),
            module(
                "app.research_service", "शोध सेवा", "Research Service", CapabilityScope.APP,
                when (onlineStatus) {
                    CapabilityStatus.ACTIVE -> CapabilityStatus.CODE_ONLY
                    CapabilityStatus.ERROR -> CapabilityStatus.ERROR
                    else -> CapabilityStatus.NOT_TESTED
                },
                if (onlineStatus == CapabilityStatus.ACTIVE) "सेवा पहुँच में है; इस सत्र में शोध कार्य नहीं चला।" else "सेवा अभी सत्यापित नहीं।",
                if (onlineStatus == CapabilityStatus.ACTIVE) "Service reachable; no research run in this session." else "Service is not verified right now."
            ),
            module(
                "app.updates", "ऐप अपडेट", "App Updates", CapabilityScope.APP, updateStatus,
                "अपडेट जाँच इस सत्र में दर्ज नहीं हुई।", "No update check is recorded in this session."
            ),
            module(
                "app.quantum_lab", "क्वांटम लैब", "Quantum Lab", CapabilityScope.APP, CapabilityStatus.CODE_ONLY,
                "यह शैक्षिक शास्त्रीय सिमुलेशन है; भौतिक QPU नहीं।", "Educational classical simulation; not a physical QPU."
            ),
            module(
                "app.cores", "कोर", "Cores", CapabilityScope.APP, CapabilityStatus.CODE_ONLY,
                "कोड मौजूद है; इस सत्र में संचालन प्रमाणित नहीं।", "Code exists; operation is not proven in this session."
            ),
            module(
                "app.science_lab", "साइंस लैब", "Science Lab", CapabilityScope.APP, CapabilityStatus.CODE_ONLY,
                "कोड मौजूद है; इस सत्र में संचालन प्रमाणित नहीं।", "Code exists; operation is not proven in this session."
            ),
            module(
                "app.calculator", "कैलकुलेटर", "Calculator", CapabilityScope.APP, CapabilityStatus.CODE_ONLY,
                "कोड मौजूद है; इस सत्र में संचालन प्रमाणित नहीं।", "Code exists; operation is not proven in this session."
            ),
            module(
                "app.benchmark", "बेंचमार्क", "Benchmark", CapabilityScope.APP, CapabilityStatus.CODE_ONLY,
                "कोड मौजूद है; इस सत्र में बेंचमार्क नहीं चला।", "Code exists; no benchmark ran in this session."
            ),
            module(
                "app.app_builder", "ऐप बिल्डर", "App Builder", CapabilityScope.APP, CapabilityStatus.CODE_ONLY,
                "कोड मौजूद है; इस सत्र में प्रोटोटाइप नहीं बना।", "Code exists; no prototype was built in this session."
            ),
            module(
                "app.website_builder", "वेबसाइट बिल्डर", "Website Builder", CapabilityScope.APP, CapabilityStatus.CODE_ONLY,
                "कोड मौजूद है; इस सत्र में साइट नहीं बनी।", "Code exists; no site was built in this session."
            )
        )

        return SystemSnapshot(
            appName = facts.appName,
            creator = facts.creator,
            packageName = facts.packageName,
            versionName = facts.versionName,
            versionCode = facts.versionCode,
            provider = provider,
            chatModel = chatModel,
            visionModel = visionModel,
            backendUrl = facts.backendUrl,
            backendReachable = facts.backendReachable,
            tokenConfigured = facts.tokenConfigured,
            serverReportFetched = facts.backendReport.fetched,
            modules = modules
        )
    }
}
