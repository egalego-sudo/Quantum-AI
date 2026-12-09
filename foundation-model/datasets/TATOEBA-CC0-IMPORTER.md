# Tatoeba CC0 Hindi/English draft preparation

This tool is deliberately a **draft-only preparation utility**. It does not download
data, grant permission, verify source provenance, detect personal data, or certify
translation quality.

## Inputs

1. The extracted four-column `sentences_CC0` TSV from one pinned Tatoeba export.
2. The extracted two-column `links` TSV from that same export date.

Do not substitute the general `sentences` export (CC BY 2.0 FR). Tatoeba's
CC0 contribution guidance says CC0 currently applies only to original sentences;
translations are derivative works. The links file is used only to keep linked IDs
in the same split as a leakage precaution. It is not a license grant. Even when
both IDs appear in the CC0 input, every record is marked `parallel_pair_eligible=false`
and `license_pair_review_required=true`; no bilingual pair is approved or emitted
as training-ready.

## Provenance and file safety

Before parsing, the importer rejects symlinked inputs/output, non-regular source
files, identical sentence/link inputs, and any output path that aliases either
source file. This prevents an accidental output-path selection from destroying
the downloaded source archive or TSV. It computes SHA-256 for both original input
files and stores their filenames and hashes in every draft record and in the
summary output. These hashes identify bytes; they do not prove that the inputs
came from Tatoeba, establish the export date, or grant any rights. The operator
must still preserve the original pinned export and verify its provenance.

## Run locally

```sh
python3 foundation-model/datasets/prepare_tatoeba_cc0.py \
  --cc0-sentences-tsv /path/to/sentences_CC0.tsv \
  --links-tsv /path/to/links.tsv \
  --output /path/to/tatoeba-cc0-draft.jsonl
python3 -m unittest discover -s foundation-model/datasets -p 'test_prepare_tatoeba_cc0.py'
```

The output is always tagged `review_status=pending` and `usage=not_permitted`.
Connected link components are assigned a single deterministic split only as a
leakage precaution. Unlinked rows remain isolated. The tool does not certify that
a link is a reusable bilingual pair, does not infer derivative rights, and never
sets parallel-pair eligibility to true.

Before any training use, independently pin and hash the exact source artifacts,
review the actual records for language, duplicates, PII, quality and source lineage,
and obtain explicit authorized approval. Never put this draft output in the
production manifest.
