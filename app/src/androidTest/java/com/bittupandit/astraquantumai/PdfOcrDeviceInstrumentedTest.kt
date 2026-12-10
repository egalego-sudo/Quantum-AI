package com.bittupandit.astraquantumai

import android.content.ContentValues
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.os.Build
import android.provider.MediaStore
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.filters.SdkSuppress
import androidx.test.platform.app.InstrumentationRegistry
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * End-to-end OCR regression using an image-only PDF written to MediaStore.
 *
 * This exercises PdfRenderer, bitmap rendering, both on-device ML Kit
 * recognizers, script filtering and final text assembly. Emulator CI is not
 * a substitute for repeating this test on the owner's physical handset.
 */
@RunWith(AndroidJUnit4::class)
@SdkSuppress(minSdkVersion = Build.VERSION_CODES.Q)
class PdfOcrDeviceInstrumentedTest {
    @Test
    fun imageOnlyPdfExtractsLatinAndDevanagariText() = runBlocking {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val resolver = context.contentResolver
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, "quantum-ai-ocr-regression.pdf")
            put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf")
            put(MediaStore.MediaColumns.RELATIVE_PATH, "Download/QUANTUM-AI-OCR-Test")
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val uri = requireNotNull(resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)) {
            "Could not create the temporary OCR PDF in MediaStore"
        }

        try {
            resolver.openOutputStream(uri, "w").use { output ->
                requireNotNull(output) { "Could not open the temporary OCR PDF for writing" }
                val document = createScannedPdf()
                try {
                    document.writeTo(output)
                } finally {
                    document.close()
                }
            }
            resolver.update(uri, ContentValues().apply {
                put(MediaStore.MediaColumns.IS_PENDING, 0)
            }, null, null)

            val extracted = withTimeout(180_000L) {
                PdfOcrExtractor.extract(context, uri)
            }
            assertTrue(
                "Latin OCR text was not found in the image-only PDF. Extracted: $extracted",
                extracted.contains("QUANTUM", ignoreCase = true) ||
                    extracted.contains("ENGLISH", ignoreCase = true)
            )
            assertTrue(
                "Devanagari OCR text was not found in the image-only PDF. Extracted: $extracted",
                extracted.any { it in '\u0900'..'\u097F' }
            )
        } finally {
            resolver.delete(uri, null, null)
        }
    }

    private fun createScannedPdf(): PdfDocument {
        val bitmap = Bitmap.createBitmap(1600, 900, Bitmap.Config.ARGB_8888)
        try {
            val canvas = Canvas(bitmap)
            canvas.drawColor(Color.WHITE)
            val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.BLACK
                textSize = 68f
                typeface = Typeface.create("sans-serif", Typeface.NORMAL)
            }
            canvas.drawText("QUANTUM ENGLISH TEST", 90f, 300f, paint)
            canvas.drawText("क्वांटम हिंदी परीक्षण", 90f, 520f, paint)

            return PdfDocument().apply {
                val page = startPage(
                    PdfDocument.PageInfo.Builder(1600, 900, 1).create()
                )
                page.canvas.drawBitmap(bitmap, 0f, 0f, null)
                finishPage(page)
            }
        } finally {
            bitmap.recycle()
        }
    }
}
