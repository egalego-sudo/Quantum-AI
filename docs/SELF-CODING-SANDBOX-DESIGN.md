# Secure sandbox design boundary

**Creator by Bittu Pandit**

Current state: **design documented, sandbox not implemented or available**. The production backend process must never execute untrusted model-generated source or shell commands.

## Required deployment shape

- A separate, disposable worker pool or short-lived VM/container service isolated from the Android-facing production backend.
- Rootless runtime, read-only base image, fresh per-job workspace, no host socket or host filesystem mounts, no credentials, no network by default, and an allowlisted toolchain image pinned by digest.
- Apply cgroup CPU, memory, process, disk and wall-clock limits; enforce bounded log/output/artifact sizes and terminate the entire process group on timeout/cancellation.
- Never run package install hooks or network downloads from generated projects. Inputs are data-only validated patch proposals; require a human-reviewed immutable base commit.
- Collect only sanitized logs, exit status, test names/results, image digest and artifact hashes. Keep untrusted stdout/stderr bounded and escape it in dashboards.
- Destroy workspace and ephemeral credentials after job completion. Record an audit event and cleanup result; tests and scans run before artifact release.
- Host access to deployment, signing, production databases, release publishing, and merge remains outside the sandbox and requires separate explicit approval.

## Rollout gates

1. Threat model and independent security review.
2. Provider selection and proof of kernel/container isolation; Docker alone is not assumed to be a security boundary.
3. Rootless worker implementation and adversarial isolation/resource-exhaustion tests.
4. Authenticated job API with queue controls, cancellation, retention and audit.
5. CI integration running only against isolated synthetic fixtures.
6. Operational monitoring, patching, incident response, and documented limits.

No local backend child process, `eval`, `vm`, or permissive container execution is an acceptable substitute. Because this repository session has no runtime/host setup or security-verification environment, this change deliberately adds no code-execution endpoint.
