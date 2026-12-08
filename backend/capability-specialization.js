/**
 * Backward-compatible capability specialization API.
 * Local profile resolution stays dependency-free; universal profiles are
 * composed here so the pure local matcher can be tested in isolation.
 */
import {
  buildLocalCapabilityGuides,
  resolveLocalCapabilityProfiles
} from "./capability-profiles-core.js";
import {
  buildUniversalCapabilityInstructions,
  selectUniversalCapabilityProfiles
} from "./universal-capability-profiles.js";

function resolveCapabilityProfiles(prompt) {
  const local = resolveLocalCapabilityProfiles(prompt);
  const universalProfiles = selectUniversalCapabilityProfiles(prompt);
  return {
    local,
    universalProfiles: [...universalProfiles],
    selectedProfiles: [...new Set([...local.selectedProfiles, ...universalProfiles])]
  };
}

export function selectCapabilityProfiles(prompt) {
  return [...resolveCapabilityProfiles(prompt).selectedProfiles];
}

export function buildCapabilityInstructions(prompt) {
  const value = String(prompt ?? "").trim();
  if (!value) return "";

  const resolved = resolveCapabilityProfiles(value);
  const guides = buildLocalCapabilityGuides(value, resolved.local);
  const universalGuidance = buildUniversalCapabilityInstructions(value);
  if (universalGuidance) guides.push(universalGuidance);
  if (!guides.length) return "";

  return [
    "[CAPABILITY-SPECIFIC EXECUTION CHECKLIST — task framing, not a capability guarantee]",
    ...guides,
    "IMPLEMENTATION EVIDENCE GATE: distinguish code drafted, code committed, build executed, tests executed and results independently verified. Name exact versions/environment. If a tool, compiler, hardware device, account or source is unavailable, state the limitation; do not imply it was used."
  ].join("\n");
}
