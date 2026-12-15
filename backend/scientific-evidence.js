const MAX_CLAIM_CHARS = 500;
const MAX_STUDIES = 20;
const STUDY_TYPES = new Set([
  "systematic_review",
  "meta_analysis",
  "randomized_controlled_trial",
  "controlled_observational",
  "observational",
  "case_report",
  "preprint",
  "guideline",
  "other"
]);

function fail(message) {
  const error = new TypeError(message);
  error.statusCode = 400;
  throw error;
}

function safeText(value, field, max) {
  if (typeof value !== "string") fail(field + " must be text.");
  const result = value.trim();
  if (!result || result.length > max) fail(field + " is empty or too long.");
  return result;
}

function safeHttpsUrl(value) {
  let parsed;
  try { parsed = new URL(value); } catch { fail("Every study URL must be a valid HTTPS URL."); }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) fail("Every study URL must be a public HTTPS URL without embedded credentials.");
  return parsed.toString();
}

/**
 * Audits supplied study metadata and evidence gaps. It does not fetch sources,
 * inspect full papers, establish independence, or decide whether a claim is true.
 */
export function assessScientificEvidence({ claim, studies } = {}) {
  const safeClaim = safeText(claim, "Claim", MAX_CLAIM_CHARS);
  if (!Array.isArray(studies) || studies.length > MAX_STUDIES) {
    fail("Studies must be an array containing no more than 20 entries.");
  }
  const seenUrls = new Set();
  const records = studies.map((study, index) => {
    if (!study || typeof study !== "object" || Array.isArray(study)) fail("Study " + (index + 1) + " must be an object.");
    const title = safeText(study.title, "Study title", 240);
    const url = safeHttpsUrl(safeText(study.url, "Study URL", 2_048));
    if (seenUrls.has(url)) fail("Duplicate study URLs are not allowed.");
    seenUrls.add(url);
    if (!STUDY_TYPES.has(study.studyType)) fail("Study " + (index + 1) + " has an unsupported studyType.");
    const year = study.year == null ? null : Number(study.year);
    if (year !== null && (!Number.isInteger(year) || year < 1800 || year > 2100)) fail("Study year is invalid.");
    const sampleSize = study.sampleSize == null ? null : Number(study.sampleSize);
    if (sampleSize !== null && (!Number.isSafeInteger(sampleSize) || sampleSize < 1 || sampleSize > 1_000_000_000)) {
      fail("Study sampleSize must be a positive safe integer.");
    }
    for (const key of ["controlGroup", "preregistered", "peerReviewed", "replicated"]) {
      if (study[key] != null && typeof study[key] !== "boolean") fail("Study " + key + " must be boolean when supplied.");
    }
    const limitations = study.limitations == null ? [] : study.limitations;
    if (!Array.isArray(limitations) || limitations.length > 10 || limitations.some(item => typeof item !== "string" || item.trim().length > 300)) {
      fail("Study limitations must be an array of at most 10 short text items.");
    }
    return {
      title,
      url,
      studyType: study.studyType,
      year,
      sampleSize,
      controlGroup: study.controlGroup ?? null,
      preregistered: study.preregistered ?? null,
      peerReviewed: study.peerReviewed ?? null,
      replicated: study.replicated ?? null,
      limitations: limitations.map(item => item.trim()),
      metadataComplete: [year !== null, sampleSize !== null, study.controlGroup != null, study.peerReviewed != null, study.replicated != null].filter(Boolean).length
    };
  });
  const gaps = [];
  if (!records.length) gaps.push("No study records were supplied.");
  if (records.some(item => item.year === null)) gaps.push("Publication year is missing for one or more records.");
  if (records.some(item => item.sampleSize === null)) gaps.push("Sample size is missing for one or more records.");
  if (records.some(item => item.peerReviewed === null)) gaps.push("Peer-review status is unknown for one or more records.");
  if (records.some(item => item.controlGroup === null)) gaps.push("Control-group information is missing for one or more records.");
  if (records.some(item => item.replicated === null)) gaps.push("Independent replication status is unknown for one or more records.");
  if (records.some(item => !item.limitations.length)) gaps.push("Stated study limitations are missing for one or more records.");
  if (new Set(records.map(item => new URL(item.url).hostname)).size < records.length) {
    gaps.push("Some records share a publisher host; source independence has not been established.");
  }
  const metadataItems = records.reduce((sum, item) => sum + item.metadataComplete, 0);
  const metadataPossible = records.length * 5;
  return {
    kind: "scientific_evidence_audit",
    claim: safeClaim,
    sourceCount: records.length,
    studies: records,
    metadataCoverage: metadataPossible ? Number((metadataItems / metadataPossible).toFixed(3)) : 0,
    evidenceGaps: gaps,
    verdict: "not_independently_verified",
    sourceContentFetched: false,
    sourceIndependenceVerified: false,
    claimTruthEstablished: false,
    limitation: "This is a metadata and evidence-gap audit of user-supplied records only. It does not retrieve or read the linked sources, assess their methods directly, or prove the claim."
  };
}
