package com.bittupandit.astraquantumai

import org.json.JSONArray
import org.json.JSONObject

// Local chat persistence format. Keep these keys stable: older installs
// store history in this exact shape.
internal data class ChatLine(val from: String, val text: String)

internal fun restoreChatHistory(raw: String?): List<ChatLine> {
    if (raw.isNullOrBlank()) return listOf(ChatLine("QUANTUM AI", "नमस्ते! मैं QUANTUM AI हूँ। अपना सवाल पूछिए—मैं Groq AI से उत्तर तैयार करूँगा।"))
    return runCatching {
        val array = JSONArray(raw)
        List(array.length()) { index ->
            val item = array.getJSONObject(index)
            ChatLine(item.optString("from", "QUANTUM AI"), item.optString("text"))
        }.filter { it.text.isNotBlank() }.ifEmpty {
            listOf(ChatLine("QUANTUM AI", "नमस्ते! मैं QUANTUM AI हूँ। अपना सवाल पूछिए।"))
        }
    }.getOrElse { listOf(ChatLine("QUANTUM AI", "पुरानी चैट पढ़ी नहीं जा सकी। नई बातचीत शुरू करें।")) }
}

internal fun encodeChatHistory(chat: List<ChatLine>): String {
    val array = JSONArray()
    chat.takeLast(100).forEach { item ->
        array.put(JSONObject().put("from", item.from).put("text", item.text))
    }
    return array.toString()
}
