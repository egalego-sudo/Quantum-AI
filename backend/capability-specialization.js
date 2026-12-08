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

const EVIDENCE_GATE =
  "IMPLEMENTATION EVIDENCE GATE: distinguish code drafted, code committed, build executed, tests executed and results independently verified. Name exact versions/environment. If a tool, compiler, hardware device, account or source is unavailable, state the limitation; do not imply it was used.";

function normalizePrompt(prompt) {
  return String(prompt ?? "").trim();
}

function resolveCapabilityProfiles(prompt) {
  const value = normalizePrompt(prompt);
  if (!value) {
    return {
      local: resolveLocalCapabilityProfiles(""),
      universalProfiles: [],
      selectedProfiles: []
    };
  }

  const local = resolveLocalCapabilityProfiles(value);
  const universalProfiles = selectUniversalCapabilityProfiles(value);
  return {
    local,
    universalProfiles: [...universalProfiles],
    selectedProfiles: [
      ...new Set([...(local.selectedProfiles ?? []), ...universalProfiles])
    ]
  };
}

export function selectCapabilityProfiles(prompt) {
  const value = normalizePrompt(prompt);
  if (!value) return [];
  return [...resolveCapabilityProfiles(value).selectedProfiles];
}

export function buildCapabilityInstructions(prompt) {
  const value = normalizePrompt(prompt);
  if (!value) return "";

  const resolved = resolveCapabilityProfiles(value);
  const guides = buildLocalCapabilityGuides(value, resolved.local);
  const universalGuidance = buildUniversalCapabilityInstructions(value);
  if (universalGuidance) guides.push(universalGuidance);
  if (!guides.length) return "";

  return [
    "[CAPABILITY-SPECIFIC EXECUTION CHECKLIST — task framing, not a capability guarantee]",
    ...guides,
    EVIDENCE_GATE
  ].join("\n");
}
