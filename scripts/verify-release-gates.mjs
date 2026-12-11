import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

// Static guard for the release path. It runs in CI on every pull request, so a
// future edit that makes main pushes publish a release fails before merge.
const path = new URL("../.github/workflows/android-build.yml", import.meta.url);
const source = await readFile(path, "utf8");

assert.doesNotMatch(source, /^\s*pull_request:/m, "The Android build must not run for pull requests.");

const workflowPermissions = source.slice(0, source.indexOf("\njobs:"));
assert.match(workflowPermissions, /permissions:\n\s+contents: read/, "The build workflow must be read-only by default.");
assert.doesNotMatch(workflowPermissions, /contents: write/, "Write access must not be granted to the whole workflow.");

const releaseJobStart = source.indexOf("\n  release:");
assert.ok(releaseJobStart > 0, "A dedicated release job must exist.");
const buildJob = source.slice(source.indexOf("\n  build:"), releaseJobStart);
const releaseJob = source.slice(releaseJobStart);

assert.match(releaseJob, /permissions:\n\s+contents: write/, "Only the release job may write to the repository.");
assert.doesNotMatch(buildJob, /gh release create/, "The build job must not publish a release.");
assert.match(releaseJob, /gh release create/, "The release job must be the only publisher.");

const approval = source.match(/RELEASE_PUBLISH_APPROVED: \$\{\{([^}]*)\}\}/);
assert.ok(approval, "RELEASE_PUBLISH_APPROVED gate must be defined.");
assert.match(approval[1], /github\.event_name == 'workflow_dispatch'/, "Publishing must require a manual run.");
assert.match(approval[1], /inputs\.publish_release == true/, "Publishing must require publish_release=true.");
assert.doesNotMatch(approval[1], /event_name == 'push'/, "A push must never approve publishing.");

assert.match(
  releaseJob,
  /if: .*github\.event_name == 'workflow_dispatch'.*inputs\.publish_release == true/,
  "The release job itself must repeat the manual approval condition."
);
assert.match(releaseJob, /actions\/download-artifact@v4/, "The release job must reuse the verified build artifact.");
assert.match(releaseJob, /UPDATE-METADATA\.json/, "The release must include update metadata.");
assert.match(releaseJob, /UPDATE-METADATA\.sig/, "The release must include the metadata signature.");

console.log("PASS Release gate: manual dispatch only, least-privilege release job, artifact reuse, signed metadata present.");
