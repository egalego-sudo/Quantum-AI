# Official Mozilla Common Voice Hindi v27.0 — metadata audit

**Project:** QUANTUM AI G09 corpus readiness  
**Review date:** 2026-12-09  
**Status:** Public metadata inspected; candidate only; no download, no artifact hash, no approval, no training.

## Exact candidate identity

- Dataset title: Common Voice Scripted Speech 27.0 - Hindi
- Mozilla Data Collective dataset ID: `cmu5vlext009to107ev1s9lk8`
- Official dataset page: https://mozilladatacollective.com/datasets/cmu5vlext009to107ev1s9lk8
- Steward: Mozilla Common Voice
- Release date shown on page: 2026-09-17
- Underlying corpus snapshot named in datasheet: `cv-corpus-27.0-2026-09-11`
- Locale: `hi` (Hindi)
- Task: ASR only
- Format: MP3
- Catalog size: 546.57 MB
- Listed filename: `common-voice-scripted-speech-27-0-hindi-25c8439c.tar.gz`
- Declared license: CC0-1.0

## Official page metadata captured

The public datasheet reports:

| Measure | Published value |
|---|---:|
| Total clips | 19,061 |
| Recorded speech | 26.74 hours |
| Validated speech | 15.71 hours |
| Speakers | 485 |
| Source text sentences | 42,170 |
| Validated sentences | 32,206 |
| Unvalidated sentences | 9,964 |
| Pending sentences | 9,957 |
| Rejected sentences | 7 |
| Reported sentences | 147 |
| Validated clips | 11,203 |
| Invalidated clips | 981 |
| Other/unresolved clips | 6,877 |
| Train clips | 4,899 |
| Dev clips | 2,822 |
| Test clips | 3,402 |
| Validated clips covered by train/dev/test | 11,123 (99.3%) |

The page says the train/dev/test split covers 11,123 of 11,203 validated clips. The three split counts sum to 11,123. The remaining validated clips are not represented in those three published splits and must not be silently added to training.

Published text provenance: 32,033 sentences (99.5%) are labelled `sentence-collector`; 173 are `Other`. This is source metadata, not independent proof of copyright, privacy, or consent for every sentence.

The page exposes a five-sentence sample, but a tiny sample is not a quality audit. The full archive and rows/audio have not been inspected.

## Rights and restrictions visible on the official page

The page declares CC0-1.0 and says:
- Do not attempt to determine the identity of speakers.
- Do not re-host or re-share the dataset.

The dataset is explicitly intended for automatic speech recognition (ASR), with possible computer-aided language learning and language/heritage revitalisation uses. It is **not a general Hindi text corpus** and is not evidence of a Hindi/English bilingual corpus. Do not feed it to the general language-model pretraining pipeline as ordinary text.

Mozilla's documentation says language datasets are CC0 and that Common Voice downloads are now exclusively distributed through Mozilla Data Collective. It also describes train/dev/test as speaker-separated. The dataset-specific page restrictions must be preserved in any use.

## Download/access status

The Mozilla Data Collective API documentation states:
- Public dataset catalog and dataset-detail metadata are unauthenticated.
- Creating a dataset download requires an API key.
- Download access also requires the account/profile and terms requirements to have been completed in the web interface.
- The API returns a temporary signed download URL only after those checks.

No account was created, no terms were accepted, no API key was generated or used, and no download was attempted in this work. No credentials were requested or stored.

## Required next actions before any training decision

1. An authorized maintainer must complete the Mozilla Data Collective account/profile and terms process personally.
2. Download the exact dataset artifact through the official interface/API and retain the original file locally; do not upload/re-host it in this repository.
3. Record the exact returned filename, byte size, download timestamp, dataset ID, and SHA-256 computed over the actual downloaded bytes. Do not substitute the catalog size for a byte-level check.
4. Safely extract the archive and run `audit_mdc_common_voice_release.py` against the exact extracted Hindi locale directory. Preserve its archive and per-clip checksums.
5. Independently review speaker split integrity, transcript/audio matching, language quality, PII/privacy, consent/source lineage, and a stratified human-reviewed transcript/audio sample. Do not attempt speaker identification.
6. Decide whether the intended use is ASR-only. Any proposed LM pretraining use needs a separate documented rationale and review; this dataset's published task is ASR.
7. Keep the production manifest empty until an authorized reviewer approves the exact artifact and intended use. The current manifest remains `{"manifest_version":1,"datasets":[]}`.

## Sources

- Official Hindi v27.0 dataset page: https://mozilladatacollective.com/datasets/cmu5vlext009to107ev1s9lk8
- Mozilla Common Voice dataset access, license and split documentation: https://common-voice.github.io/common-voice-docs/en/datasets/
- Mozilla Data Collective API documentation (public metadata vs authenticated download): https://mozilladatacollective.com/api-reference/docs

**Conclusion:** This is now a precisely identified official Hindi ASR candidate with useful public metadata. It is not a downloaded or locally verified artifact, not an approved dataset, and not a training corpus for QUANTUM AI's general foundation-model pretraining.

## Additional official-page privacy and provenance details

A direct inspection of the exact MDC dataset page confirms the dataset ID
`cmu5vlext009to107ev1s9lk8`, release date 2026-09-17, archive filename, and
the published dataset details above. The page also documents that each clip row
can include a hashed `client_id`, plus optional age, gender, accent, and
language-variant fields. These are contributor-linked attributes; do not use
them to infer identities or profile individual speakers. The page expressly
forbids attempts to identify speakers and forbids re-hosting/re-sharing the
dataset.

The page reports 99.5% of text-corpus sentences as `sentence-collector` and
0.5% as `Other`. The published CC0 declaration is useful license evidence,
but a maintainer should still review the source mix, dataset-specific privacy
information, and intended-use constraints before any approved training run.

Directly verified source: https://mozilladatacollective.com/datasets/cmu5vlext009to107ev1s9lk8
