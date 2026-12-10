package com.bittupandit.astraquantumai

/**
 * Resolves the voice input/output language from a saved preference and the
 * device language. Voice input and speech output were previously locked to
 * hi-IN for every user, including users with an English device.
 */
internal object VoiceLanguage {
    const val AUTO = "auto"
    const val HINDI = "hi-IN"
    const val ENGLISH = "en-IN"
    val options = listOf(AUTO, HINDI, ENGLISH)

    fun normalize(preference: String?): String = when (preference) {
        HINDI, ENGLISH -> preference
        else -> AUTO
    }

    fun resolve(preference: String?, deviceTag: String?): String {
        when (normalize(preference)) {
            HINDI -> return HINDI
            ENGLISH -> return ENGLISH
        }
        val deviceLanguage = (deviceTag ?: "")
            .substringBefore('-')
            .substringBefore('_')
            .lowercase()
        return if (deviceLanguage == "en") ENGLISH else HINDI
    }

    fun prompt(preference: String?, deviceTag: String?): String =
        if (resolve(preference, deviceTag) == ENGLISH) {
            "Speak your question to QUANTUM AI"
        } else {
            "QUANTUM AI से हिंदी में बोलकर पूछें"
        }

    fun label(option: String): String = when (option) {
        HINDI -> "हिंदी"
        ENGLISH -> "English"
        else -> "Auto"
    }
}
