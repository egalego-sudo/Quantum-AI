package com.bittupandit.astraquantumai

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class Phase1SandboxPolicyTest {
    @Test
    fun allowsOnlyTheExactEmulatorSandboxEndpointInDebugBuilds() {
        assertTrue(Phase1SandboxPolicy.isAllowed(true, "http://10.0.2.2:8080"))
        assertTrue(Phase1SandboxPolicy.isAllowed(true, "http://10.0.2.2:8080/"))
        assertFalse(Phase1SandboxPolicy.isAllowed(false, "http://10.0.2.2:8080"))
        assertFalse(Phase1SandboxPolicy.isAllowed(true, "https://astraquantum-ai.onrender.com"))
        assertFalse(Phase1SandboxPolicy.isAllowed(true, "http://127.0.0.1:8080"))
        assertFalse(Phase1SandboxPolicy.isAllowed(true, "http://10.0.2.2:8081"))
        assertFalse(Phase1SandboxPolicy.isAllowed(true, "http://10.0.2.2:8080/other-path"))
        assertFalse(Phase1SandboxPolicy.isAllowed(true, "http://10.0.2.2:8080?redirect=https://example.com"))
    }

    @Test
    fun endpointIsTheDedicatedPhase1ExecutionRoute() {
        assertEquals("/v1/phase1/execute", Phase1SandboxPolicy.ENDPOINT_PATH)
    }

    @Test
    fun sandboxRequiresAValidPrivateTestToken() {
        assertTrue(PrivateApiTokenPolicy.isValid("7".repeat(64)))
        assertFalse(PrivateApiTokenPolicy.isValid("production-token"))
        assertFalse(PrivateApiTokenPolicy.isValid(""))
    }
}
