#!/usr/bin/env bash
# Shared parser for apksigner --print-certs output.
#
# Older build-tools print:
#   Signer #1 certificate SHA-256 digest: <hex>
# Newer build-tools print:
#   V2 Signer: certificate SHA-256 digest: <hex>
#
# Both describe the one signer of a v1/v2/v3 signed APK. Read the digest from
# either line so a build-tools update cannot make a correct signature look
# missing. Read stdin, print one lowercase digest, or nothing.
apk_signer_cert_sha256() {
  sed -n -E 's/^(Signer #1 |V[0-9.]+ Signer: )?certificate SHA-256 digest: //p' \
    | head -n 1 | tr 'A-F' 'a-f'
}
