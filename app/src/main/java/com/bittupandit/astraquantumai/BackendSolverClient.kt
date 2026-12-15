package com.bittupandit.astraquantumai

import org.json.JSONArray
import org.json.JSONObject

/**
 * Authenticated Android client for deterministic backend solvers.
 * The existing trusted-host and private-token checks remain centralized in
 * quantumApiRequest; no endpoint here can change account or production state.
 */
internal object BackendSolverClient {
    fun evaluateExpression(baseUrl: String, expression: String): String =
        quantumApiRequest(
            baseUrl,
            "/v1/solve/math",
            "POST",
            JSONObject().put("expression", expression)
        )

    fun solveLinearEquation(baseUrl: String, equation: String): String =
        quantumApiRequest(
            baseUrl,
            "/v1/solve/math",
            "POST",
            JSONObject().put("equation", equation)
        )

    fun evaluateLogic(baseUrl: String, expression: String): String =
        quantumApiRequest(
            baseUrl,
            "/v1/solve/logic",
            "POST",
            JSONObject().put("expression", expression)
        )

    fun verifyArgument(baseUrl: String, premises: List<String>, conclusion: String): String {
        val items = JSONArray()
        premises.forEach(items::put)
        return quantumApiRequest(
            baseUrl,
            "/v1/solve/logic",
            "POST",
            JSONObject().put("premises", items).put("conclusion", conclusion)
        )
    }

    fun auditScientificEvidence(baseUrl: String, claim: String, studies: JSONArray): String =
        quantumApiRequest(
            baseUrl,
            "/v1/solve/science-evidence",
            "POST",
            JSONObject().put("claim", claim).put("studies", studies)
        )
    fun solveQuadratic(baseUrl: String, a: Double, b: Double, c: Double): String =
        quantumApiRequest(
            baseUrl,
            "/v1/solve/math",
            "POST",
            JSONObject().put("quadratic", JSONObject().put("a", a).put("b", b).put("c", c))
        )

    fun solveScience(baseUrl: String, formula: String, inputs: JSONObject): String =
        quantumApiRequest(
            baseUrl,
            "/v1/solve/science",
            "POST",
            JSONObject().put("formula", formula).put("inputs", inputs)
        )

    fun listScientificSolvers(baseUrl: String): String =
        quantumApiRequest(baseUrl, "/v1/solve/science/formulas", "GET")

}
