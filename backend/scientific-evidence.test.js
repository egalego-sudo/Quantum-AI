import test from "node:test";
import assert from "node:assert/strict";
import { assessScientificEvidence } from "./scientific-evidence.js";

test("scientific evidence audit reports metadata coverage without claiming truth verification", () => {
  const result = assessScientificEvidence({
    claim: "Intervention X improves outcome Y.",
    studies: [{
      title: "A controlled study",
      url: "https://example.org/study",
      studyType: "randomized_controlled_trial",
      year: 2025,
      sampleSize: 120,
      controlGroup: true,
      preregistered: true,
      peerReviewed: true,
      replicated: false,
      limitations: ["Single-site study"]
    }]
  });
  assert.equal(result.sourceCount, 1);
  assert.equal(result.metadataCoverage, 1);
  assert.equal(result.verdict, "not_independently_verified");
  assert.equal(result.sourceContentFetched, false);
  assert.equal(result.claimTruthEstablished, false);
});

test("scientific evidence audit identifies missing metadata and empty evidence", () => {
  const empty = assessScientificEvidence({ claim: "A claim", studies: [] });
  assert.ok(empty.evidenceGaps.includes("No study records were supplied."));
  const incomplete = assessScientificEvidence({
    claim: "A claim",
    studies: [{ title: "Preprint", url: "https://example.org/preprint", studyType: "preprint" }]
  });
  assert.ok(incomplete.evidenceGaps.some(item => item.includes("Publication year")));
  assert.ok(incomplete.evidenceGaps.some(item => item.includes("Sample size")));
  assert.equal(incomplete.verdict, "not_independently_verified");
});

test("scientific evidence audit rejects malformed or unsafe source metadata", () => {
  assert.throws(() => assessScientificEvidence({ claim: "A", studies: [{ title: "bad", url: "http://example.org", studyType: "other" }] }), /HTTPS/);
  assert.throws(() => assessScientificEvidence({ claim: "A", studies: [{ title: "bad", url: "https://user:pass@example.org", studyType: "other" }] }), /credentials/);
  assert.throws(() => assessScientificEvidence({ claim: "A", studies: [{ title: "bad", url: "https://example.org", studyType: "made_up" }] }), /studyType/);
  assert.throws(() => assessScientificEvidence({ claim: "A", studies: [{ title: "same", url: "https://example.org/a", studyType: "other" }, { title: "same", url: "https://example.org/a", studyType: "other" }] }), /Duplicate/);
});
