package com.bittupandit.astraquantumai

import org.junit.Assert.assertEquals
import org.junit.Test

class PdfOcrExtractorTest {
    @Test
    fun mergeKeepsLatinOutputOnlyFromLatinRecognizer() {
        val result = mergePdfOcrLines(
            latinLines = listOf(
                PdfOcrLine(20, 0, "English line"),
                PdfOcrLine(10, 0, "गलत duplicate")
            ),
            devanagariLines = emptyList()
        )

        assertEquals("English line", result)
    }

    @Test
    fun mergeKeepsDevanagariOutputOnlyFromDevanagariRecognizer() {
        val result = mergePdfOcrLines(
            latinLines = emptyList(),
            devanagariLines = listOf(
                PdfOcrLine(10, 0, "English duplicate"),
                PdfOcrLine(20, 0, "हिंदी पंक्ति")
            )
        )

        assertEquals("हिंदी पंक्ति", result)
    }

    @Test
    fun mergeRestoresTopThenLeftReadingOrderAcrossBothScripts() {
        val result = mergePdfOcrLines(
            latinLines = listOf(
                PdfOcrLine(20, 30, "right"),
                PdfOcrLine(10, 30, "second")
            ),
            devanagariLines = listOf(
                PdfOcrLine(10, 5, "पहला"),
                PdfOcrLine(30, 0, "अंतिम")
            )
        )

        assertEquals("पहला\nsecond\nright\nअंतिम", result)
    }

    @Test
    fun mergeReturnsEmptyTextWhenRecognizersReturnOnlyWrongScriptLines() {
        val result = mergePdfOcrLines(
            latinLines = listOf(PdfOcrLine(0, 0, "हिंदी")),
            devanagariLines = listOf(PdfOcrLine(0, 0, "English"))
        )

        assertEquals("", result)
    }

    @Test
    fun mergeTrimsWhitespaceWithoutChangingLineContent() {
        val result = mergePdfOcrLines(
            latinLines = listOf(PdfOcrLine(0, 0, "  readable text  ")),
            devanagariLines = emptyList()
        )

        assertEquals("readable text", result)
    }
}
