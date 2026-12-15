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


@Composable
internal fun ScienceLabScreen(backend: String = "") {
    var reaction by remember { mutableStateOf("H2 + O2 -> H2O") }
    var reactionResult by remember { mutableStateOf("") }
    var chemicalFormula by remember { mutableStateOf("H2O") }
    var chemicalCompositionResult by remember { mutableStateOf("") }
    var linearA by remember { mutableStateOf("2") }
    var linearB by remember { mutableStateOf("-8") }
    var quadraticA by remember { mutableStateOf("1") }
    var quadraticB by remember { mutableStateOf("-3") }
    var quadraticC by remember { mutableStateOf("2") }
    var mathResult by remember { mutableStateOf("") }
    var logicExpression by remember { mutableStateOf("P -> P") }
    var logicResult by remember { mutableStateOf("") }
    var logicBusy by remember { mutableStateOf(false) }
    var backendScienceResult by remember { mutableStateOf("") }
    var backendScienceBusy by remember { mutableStateOf(false) }
    var backendQuadraticResult by remember { mutableStateOf("") }
    var backendQuadraticBusy by remember { mutableStateOf(false) }
    val solverScope = rememberCoroutineScope()
    var forceMass by remember { mutableStateOf("5") }
    var forceAcceleration by remember { mutableStateOf("9.8") }
    var physicsResult by remember { mutableStateOf("") }
    var elementQuery by remember { mutableStateOf("") }
    var unitValue by remember { mutableStateOf("1") }
    var unitFrom by remember { mutableStateOf("km") }
    var unitTo by remember { mutableStateOf("m") }
    var unitResult by remember { mutableStateOf("") }
    var formulaQuery by remember { mutableStateOf("") }
    val allScienceFormulas = remember { ScienceFormulaCatalog.formulas + AdvancedScienceFormulaCatalog.formulas }
    val visibleScienceFormulas = remember(formulaQuery) {
        val q = formulaQuery.trim().lowercase()
        if (q.isBlank()) allScienceFormulas else allScienceFormulas.filter {
            listOf(it.discipline, it.topic, it.name, it.equation, it.assumptions).any { field -> field.lowercase().contains(q) }
        }
    }
    val elements = remember(elementQuery) {
        PeriodicTableCatalog.elements.filter {
            it.name.contains(elementQuery, ignoreCase = true) ||
                it.symbol.contains(elementQuery, ignoreCase = true) ||
                it.atomicNumber.toString() == elementQuery.trim()
        }.take(30)
    }
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("QUANTUM AI UNIVERSAL SCIENCE LAB", color = white, fontSize = 18.sp, fontWeight = FontWeight.Black)
        Text("सूत्र, गणना और जाँच योग्य परिणाम। यह शुरुआती वैज्ञानिक टूलकिट है, सभी विज्ञानों का पूर्ण डेटाबेस नहीं।", color = muted, fontSize = 12.sp)
        Card(colors = CardDefaults.cardColors(containerColor = charcoal)) {
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("FORMAL LOGIC · AUTHENTICATED BACKEND SOLVER", color = mint, fontWeight = FontWeight.Bold)
                OutlinedTextField(
                    logicExpression,
                    { logicExpression = it; logicResult = "" },
                    Modifier.fillMaxWidth(),
                    label = { Text("Propositional logic expression") },
                    minLines = 2
                )
                Button(
                    enabled = backend.isNotBlank() && logicExpression.isNotBlank() && !logicBusy,
                    onClick = {
                        val submitted = logicExpression
                        logicBusy = true
                        logicResult = ""
                        solverScope.launch {
                            logicResult = withContext(Dispatchers.IO) {
                                BackendSolverClient.evaluateLogic(backend, submitted)
                            }
                            logicBusy = false
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                ) { Text(if (logicBusy) "Truth table बन रही है…" else "Backend truth table जाँचें") }
                if (logicResult.isNotBlank()) SelectionContainer {
                    Text(logicResult, color = white, fontSize = 11.sp)
                }
                Text(
                    "समर्थित: propositions, ! / ¬, & / ∧, | / ∨, -> / →, <-> / ↔ और parentheses; अधिकतम 8 variables। यह सीमित formal propositional logic है, प्राकृतिक भाषा का पूर्ण तर्क-विश्लेषण नहीं।",
                    color = muted,
                    fontSize = 10.sp
                )
            }
        }
        Card(colors = CardDefaults.cardColors(containerColor = charcoal)) {
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("CHEMISTRY · REACTION BALANCER", color = mint, fontWeight = FontWeight.Bold)
                OutlinedTextField(reaction, { reaction = it }, Modifier.fillMaxWidth(), label = { Text("Reaction (उदा. H2 + O2 -> H2O)") })
                Button(onClick = {
                    reactionResult = runCatching { ChemicalEquationBalancer.balance(reaction).equation }
                        .getOrElse { "हल नहीं मिला: " + (it.message ?: "असमर्थित समीकरण") }
                }, modifier = Modifier.fillMaxWidth()) { Text("समीकरण संतुलित करें") }
                if (reactionResult.isNotBlank()) Text(reactionResult, color = white, fontWeight = FontWeight.SemiBold)
                Text("सीमा: सामान्य neutral formula, parentheses और 2–6 पदार्थ; hydrates, ionic charge और redox half-reactions अभी समर्थित नहीं।", color = muted, fontSize = 10.sp)
            }
        }
        Card(colors = CardDefaults.cardColors(containerColor = charcoal)) {
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("CHEMISTRY · MOLAR MASS & COMPOSITION", color = mint, fontWeight = FontWeight.Bold)
                OutlinedTextField(chemicalFormula, { chemicalFormula = it }, Modifier.fillMaxWidth(), label = { Text("Chemical formula (उदा. H2O, Ca(OH)2)") })
                Button(onClick = {
                    chemicalCompositionResult = runCatching {
                        val result = ChemicalCompositionCalculator.analyze(chemicalFormula)
                        "Molar mass: ${result.molarMassGPerMol} g/mol\\nAtoms: " +
                            result.atomCounts.entries.joinToString { it.key + " = " + it.value } +
                            "\\nMass %: " + result.massPercentByElement.entries.joinToString { it.key + " = " + "%.2f".format(it.value) + "%" }
                    }.getOrElse { "गणना नहीं हुई: " + (it.message ?: "Formula जाँचें") }
                }, modifier = Modifier.fillMaxWidth()) { Text("Molar mass और composition निकालें") }
                if (chemicalCompositionResult.isNotBlank()) Text(chemicalCompositionResult, color = white, fontSize = 12.sp)
                Text("सीमा: neutral formula, element symbols और parentheses; isotope-specific mass वाले तत्वों के लिए अलग डेटा चाहिए।", color = muted, fontSize = 10.sp)
            }
        }
        Card(colors = CardDefaults.cardColors(containerColor = charcoal)) {
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("MATHEMATICS · EQUATION SOLVER", color = mint, fontWeight = FontWeight.Bold)
                Text("Linear: ax + b = 0", color = white, fontSize = 12.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(linearA, { linearA = it }, Modifier.weight(1f), label = { Text("a") })
                    OutlinedTextField(linearB, { linearB = it }, Modifier.weight(1f), label = { Text("b") })
                }
                Text("Quadratic: ax² + bx + c = 0", color = white, fontSize = 12.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    OutlinedTextField(quadraticA, { quadraticA = it }, Modifier.weight(1f), label = { Text("a") })
                    OutlinedTextField(quadraticB, { quadraticB = it }, Modifier.weight(1f), label = { Text("b") })
                    OutlinedTextField(quadraticC, { quadraticC = it }, Modifier.weight(1f), label = { Text("c") })
                }
                Button(
                    enabled = backend.isNotBlank() && !backendQuadraticBusy,
                    onClick = {
                        val a = quadraticA.toDoubleOrNull()
                        val b = quadraticB.toDoubleOrNull()
                        val c = quadraticC.toDoubleOrNull()
                        if (a == null || b == null || c == null) {
                            backendQuadraticResult = "a, b और c के वैध numeric मान दें।"
                        } else {
                            backendQuadraticBusy = true
                            backendQuadraticResult = ""
                            solverScope.launch {
                                backendQuadraticResult = runCatching {
                                    withContext(Dispatchers.IO) { BackendSolverClient.solveQuadratic(backend, a, b, c) }
                                }.getOrElse { it.message ?: "Backend quadratic solver उपलब्ध नहीं है।" }
                                backendQuadraticBusy = false
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                ) { Text(if (backendQuadraticBusy) "Backend जाँच रहा है…" else "Backend से Quadratic Cross-check") }
                if (backendQuadraticResult.isNotBlank()) SelectionContainer {
                    Text(backendQuadraticResult, color = white, fontSize = 11.sp)
                }
                Button(onClick = {
                    mathResult = runCatching {
                        val linear = ElementaryMathSolver.solveLinear(linearA.toDouble(), linearB.toDouble())
                        val quad = ElementaryMathSolver.solveQuadratic(quadraticA.toDouble(), quadraticB.toDouble(), quadraticC.toDouble())
                        "Linear: x = " + linear.roots.joinToString() + "\nQuadratic: " + quad.classification +
                            "\nRoots: " + if (quad.roots.isEmpty()) "कोई वास्तविक root नहीं" else quad.roots.joinToString()
                    }.getOrElse { "इनपुट जाँचें: " + (it.message ?: "गणना नहीं हो सकी") }
                }, modifier = Modifier.fillMaxWidth()) { Text("गणना करें") }
                if (mathResult.isNotBlank()) Text(mathResult, color = white, fontSize = 12.sp)
            }
        }
        Card(colors = CardDefaults.cardColors(containerColor = charcoal)) {
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("PHYSICS · NEWTON'S SECOND LAW", color = mint, fontWeight = FontWeight.Bold)
                Button(
                    enabled = backend.isNotBlank() && !backendScienceBusy,
                    onClick = {
                        val mass = forceMass.toDoubleOrNull()
                        val acceleration = forceAcceleration.toDoubleOrNull()
                        if (mass == null || acceleration == null) {
                            backendScienceResult = "Mass और acceleration के वैध numeric मान दें।"
                        } else {
                            backendScienceBusy = true
                            backendScienceResult = ""
                            solverScope.launch {
                                backendScienceResult = runCatching {
                                    withContext(Dispatchers.IO) {
                                        BackendSolverClient.solveScience(
                                            backend, "newton_second_law",
                                            org.json.JSONObject().put("massKg", mass).put("accelerationMPerS2", acceleration)
                                        )
                                    }
                                }.getOrElse { it.message ?: "Backend science solver उपलब्ध नहीं है।" }
                                backendScienceBusy = false
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                ) { Text(if (backendScienceBusy) "Backend जाँच रहा है…" else "Backend से Newton's Law Cross-check") }
                if (backendScienceResult.isNotBlank()) SelectionContainer {
                    Text(backendScienceResult, color = white, fontSize = 11.sp)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(forceMass, { forceMass = it }, Modifier.weight(1f), label = { Text("Mass (kg)") })
                    OutlinedTextField(forceAcceleration, { forceAcceleration = it }, Modifier.weight(1f), label = { Text("Acceleration (m/s²)") })
                }
                Button(onClick = {
                    physicsResult = runCatching {
                        val result = ScienceCalculator.netForce(forceMass.toDouble(), forceAcceleration.toDouble())
                        result.name + ": " + result.value + " " + result.unit + "\n" + result.working +
                            "\nमान्यता: " + result.assumptions
                    }.getOrElse { "इनपुट जाँचें: " + (it.message ?: "गणना नहीं हो सकी") }
                }, modifier = Modifier.fillMaxWidth()) { Text("बल की गणना करें") }
                if (physicsResult.isNotBlank()) Text(physicsResult, color = white, fontSize = 12.sp)
            }
        }
        Card(colors = CardDefaults.cardColors(containerColor = charcoal)) {
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("PERIODIC TABLE · 118 ELEMENTS", color = mint, fontWeight = FontWeight.Bold)
                OutlinedTextField(elementQuery, { elementQuery = it }, Modifier.fillMaxWidth(), label = { Text("तत्व खोजें: नाम, Symbol या Atomic Number") })
                elements.forEach { element ->
                    Text(
                        element.atomicNumber.toString() + " · " + element.symbol + " · " + element.name +
                            " · " + (element.abridgedAtomicMass?.toString() ?: "मानक atomic mass नहीं") +
                            " · " + element.category,
                        color = white, fontSize = 11.sp
                    )
                }
                Text("पहले 30 matching परिणाम दिखाए जाते हैं।", color = muted, fontSize = 10.sp)
            }
        }
        Card(colors = CardDefaults.cardColors(containerColor = charcoal)) {
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("SCIENTIFIC UNIT CONVERTER", color = mint, fontWeight = FontWeight.Bold)
                OutlinedTextField(unitValue, { unitValue = it }, Modifier.fillMaxWidth(), label = { Text("मान (Value)") })
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(unitFrom, { unitFrom = it }, Modifier.weight(1f), label = { Text("From unit") })
                    OutlinedTextField(unitTo, { unitTo = it }, Modifier.weight(1f), label = { Text("To unit") })
                }
                Text("इकाइयाँ: m, km, cm, mm, mi, ft · kg, g, mg, lb · s, min, h, day · K, °C, °F · Pa, kPa, bar, atm · J, kJ, cal, kcal, Wh, kWh · L, mL, m³ · m/s, km/h, mph", color = muted, fontSize = 10.sp)
                Button(onClick = {
                    unitResult = runCatching {
                        val value = ScienceUnitConverter.convert(unitValue.toDouble(), unitFrom.trim(), unitTo.trim())
                        "$unitValue $unitFrom = $value $unitTo"
                    }.getOrElse { "रूपांतरण नहीं हुआ: " + (it.message ?: "इनपुट जाँचें") }
                }, modifier = Modifier.fillMaxWidth()) { Text("इकाई बदलें") }
                if (unitResult.isNotBlank()) SelectionContainer { Text(unitResult, color = white, fontWeight = FontWeight.SemiBold) }
                Text("अलग dimensions (जैसे kg से m) को converter अस्वीकार करता है।", color = muted, fontSize = 10.sp)
            }
        }
        Card(colors = CardDefaults.cardColors(containerColor = charcoal)) {
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                Text("FORMULA LIBRARY · " + ScienceFormulaCatalog.VERSION + " + " + AdvancedScienceFormulaCatalog.VERSION, color = mint, fontWeight = FontWeight.Bold)
                OutlinedTextField(formulaQuery, { formulaQuery = it }, Modifier.fillMaxWidth(), label = { Text("सूत्र खोजें: Physics, Biology, Chemistry, Maths...") })
                Text(visibleScienceFormulas.size.toString() + " सूत्र उपलब्ध · मूल और विस्तारित curated catalogue", color = muted, fontSize = 10.sp)
                visibleScienceFormulas.forEach { formula ->
                    Text(formula.discipline + " · " + formula.topic + " · " + formula.name, color = white, fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
                    Text(formula.equation, color = mint, fontSize = 13.sp)
                    Text("चर/इकाइयाँ: " + formula.variables.joinToString { it.symbol + " = " + it.meaning + " [" + it.siUnit + "]" }, color = muted, fontSize = 10.sp)
                    Text("मान्यताएँ: " + formula.assumptions + "\nसीमा: " + formula.validity, color = muted, fontSize = 10.sp)
                    Text("स्रोत: " + formula.sourceName + " · " + formula.sourceUrl, color = muted, fontSize = 9.sp)
                    HorizontalDivider(color = line)
                }
            }
        }
        Card(colors = CardDefaults.cardColors(containerColor = charcoal)) {
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                Text("SCIENTIFIC CONSTANTS · " + ScientificConstantsCatalog.VERSION, color = mint, fontWeight = FontWeight.Bold)
                ScientificConstantsCatalog.constants.forEach { constant ->
                    Text(constant.name + " (" + constant.symbol + ") = " + constant.value + " " + constant.unit, color = white, fontSize = 11.sp)
                    Text("अनिश्चितता: " + constant.uncertainty + " · " + constant.source, color = muted, fontSize = 9.sp)
                }
            }
        }
        Text("Creator by Bittu Pandit", color = mint, fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
    }
}
