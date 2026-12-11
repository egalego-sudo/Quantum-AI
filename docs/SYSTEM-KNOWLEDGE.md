# QUANTUM AI System Knowledge module

**Creator by Bittu Pandit**

This module gives QUANTUM AI verified knowledge about its own Android app, backend configuration and real runtime state. It is not only prompt text: every status comes from a real source, and the model receives the same read-only snapshot.

## Files

| File | Purpose |
| --- | --- |
| `app/src/main/java/com/bittupandit/astraquantumai/SystemRegistry.kt` | Status model, runtime facts, snapshot builder, secret-free prompt block. No Android imports. |
| `app/src/main/java/com/bittupandit/astraquantumai/SystemAwareness.kt` | Detects self-knowledge questions in Hindi and English and answers from the snapshot. |
| `app/src/main/java/com/bittupandit/astraquantumai/SystemStatusScreen.kt` | Read-only **System** screen in the app. |
| `app/src/main/java/com/bittupandit/astraquantumai/AstraBackendClient.kt` | `fetchBackendSystemReport()` reads `GET /v1/system`. |
| `backend/system-knowledge.js` | Builds the authenticated, secret-free server configuration report. |
| `backend/system-knowledge.test.js` | Server report and route tests. |
| `app/src/test/java/com/bittupandit/astraquantumai/SystemKnowledgeTest.kt` | Registry, awareness, language and secret-safety tests. |

## Data sources

- Package name, versionName and versionCode from the installed APK.
- Provider and model identifiers from `GET /v1/system`, or `unknown` when the report is not available.
- Backend reachability from the last health check or a successful backend answer.
- Private-token state as a boolean only; the value never enters the registry.
- Offline model file presence and whether the on-device engine loaded in this process.
- Saved local memory and project note counts.
- Account sign-in flag and app-lock setting.
- Deep Research mode flag for the current chat.

## Status rules

| State | Meaning |
| --- | --- |
| `ACTIVE` | A real runtime check or a recorded successful operation supports it. |
| `INACTIVE` | Available but switched off, empty or not started. |
| `NOT_CONFIGURED` | Required configuration or model file is missing. |
| `ERROR` | A real failure was recorded. |
| `NOT_TESTED` | Configuration exists; no operation was verified yet. |
| `CODE_ONLY` | Code exists; active operation is not proven. |

Code presence alone never produces `ACTIVE`. Modules without a recorded run (Calculator, Science Lab, Quantum Lab, Cores, Benchmark, App Builder, Website Builder, File Analysis) stay `CODE_ONLY` in a fresh session.

## Answer behaviour

Self-knowledge questions go to the deterministic responder, not the model:

- Who are you? / तुम कौन हो?
- Who created you? / तुम्हें किसने बनाया?
- Which model? / तुम्हारा मॉडल कौन-सा है?
- What is your backend? / तुम्हारा Backend क्या है?
- Which modules are active? / कौन-कौन से मॉड्यूल सक्रिय हैं?
- What are your capabilities and limits?
- How many features work?

Each answer separates verified information, unverified information, unavailable features and current limits. The current chat mode is always shown separately from the complete app.

Other questions carry a compact `QUANTUM AI SYSTEM KNOWLEDGE` block. The backend prompt states that this block is authoritative, that `CODE_ONLY` must not be called active, that chat limits are not app limits, and that the block contains no secret.

## Security

- No API key, password, token, connection string or private user data is stored in the registry or shown in answers.
- The screen and the responder are read-only; neither can enable, disable or reconfigure a module.
- `GET /v1/system` requires the existing private token or account authentication and returns configuration states only.
- Existing Groq integration, package ID, secure preferences and app security are unchanged.

## Known limits

- Provider model identifiers are configuration, not QUANTUM AI-owned trained weights.
- A successful health check proves server reachability, not a successful AI answer.
- Voice availability is `NOT_TESTED` until a device check runs, because the registry does not start the speech engine by itself.
- Real-device QA is still required for installation, offline inference, voice, files and visual layout.
