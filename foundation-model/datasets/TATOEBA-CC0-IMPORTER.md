# Tatoeba CC0 Hindi/English draft preparation

This tool is deliberately a **draft-only preparation utility**. It does not download
data, grant permission, verify source provenance, detect personal data, or certify
translation quality.

## Inputs

1. The extracted four-column `sentences_CC0` TSV from one pinned Tatoeba export.
2. The extracted two-column `links` TSV from that same export date.

Do not substitute the general `sentences` export (CC BY 2.0 FR). The CC0 export
contains only sentences offered under CC0. Keep a translation pair only when both
sentence IDs are present in that CC0 file; a link to an absent ID is ignored.
This conservative filter is necessary because Tatoeba states that translations are
derivative works and are not themselves automatically CC0.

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
