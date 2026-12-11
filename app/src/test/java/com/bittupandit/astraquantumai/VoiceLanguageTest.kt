package com.bittupandit.astraquantumai

import org.junit.Assert.assertEquals
import org.junit.Test

class VoiceLanguageTest {
    @Test
    fun explicitPreferenceWinsOverDeviceLanguage() {
        assertEquals(VoiceLanguage.HINDI, VoiceLanguage.resolve(VoiceLanguage.HINDI, "en-US"))
        assertEquals(VoiceLanguage.ENGLISH, VoiceLanguage.resolve(VoiceLanguage.ENGLISH, "hi-IN"))
    }

    @Test
    fun autoFollowsAnEnglishDeviceAndKeepsHindiOtherwise() {
        assertEquals(VoiceLanguage.ENGLISH, VoiceLanguage.resolve(VoiceLanguage.AUTO, "en-GB"))
        assertEquals(VoiceLanguage.ENGLISH, VoiceLanguage.resolve(null, "en"))
        assertEquals(VoiceLanguage.HINDI, VoiceLanguage.resolve(VoiceLanguage.AUTO, "hi-IN"))
        assertEquals(VoiceLanguage.HINDI, VoiceLanguage.resolve(VoiceLanguage.AUTO, "mr-IN"))
        assertEquals(VoiceLanguage.HINDI, VoiceLanguage.resolve(VoiceLanguage.AUTO, null))
    }

    @Test
    fun unknownPreferenceNormalizesToAuto() {
        assertEquals(VoiceLanguage.AUTO, VoiceLanguage.normalize("fr-FR"))
        assertEquals(VoiceLanguage.AUTO, VoiceLanguage.normalize(null))
        assertEquals(VoiceLanguage.ENGLISH, VoiceLanguage.normalize(VoiceLanguage.ENGLISH))
    }

    @Test
    fun recognitionPromptMatchesResolvedLanguage() {
        assertEquals(
            "Speak your question to QUANTUM AI",
            VoiceLanguage.prompt(VoiceLanguage.ENGLISH, "hi-IN")
        )
        assertEquals(
            "QUANTUM AI से हिंदी में बोलकर पूछें",
            VoiceLanguage.prompt(VoiceLanguage.AUTO, "hi-IN")
        )
    }
}
