#!/usr/bin/env bash
# Local pull-request readiness. Uses no network and no credentials.
#   ./scripts/check-pr-readiness.sh
# Exits 1 when the branch is not ready to push.
set -Eeuo pipefail

BASE="${BASE:-main}"
PROBLEMS=0
note() { echo "FAIL  $1"; PROBLEMS=$((PROBLEMS + 1)); }

BRANCH="$(git rev-parse --abbrev-ref HEAD)"
if [[ "$BRANCH" == "$BASE" ]]; then
  note "current branch is $BASE; create a work branch before opening a pull request"
else
  echo "PASS  branch is $BRANCH"
fi

if [[ -n "$(git status --porcelain)" ]]; then
  note "working tree is not clean: $(git status --porcelain | wc -l) path(s) pending"
else
  echo "PASS  working tree is clean"
fi

if git rev-parse --verify --quiet "origin/$BASE" >/dev/null; then
  AHEAD="$(git rev-list --count "origin/$BASE..HEAD")"
  echo "PASS  $AHEAD commit(s) ahead of origin/$BASE"
elif git rev-parse --verify --quiet "$BASE" >/dev/null; then
  AHEAD="$(git rev-list --count "$BASE..HEAD")"
  echo "PASS  $AHEAD commit(s) ahead of local $BASE"
else
  echo "INFO  no $BASE ref found; skipping the commit count"
fi

SECRET_PATTERN='gsk_[A-Za-z0-9]{10}|sk-[A-Za-z0-9]{20}|AKIA[0-9A-Z]{16}|BEGIN (RSA |EC )?PRIVATE KEY|-----BEGIN OPENSSH PRIVATE KEY-----'
if git grep -nE "$SECRET_PATTERN" -- . ':!*.lock' ':!scripts/check-pr-readiness.sh' >/dev/null 2>&1; then
  note "possible secret found in tracked files"
  git grep -nE "$SECRET_PATTERN" -- . ':!*.lock' ':!scripts/check-pr-readiness.sh' | head -n 5
else
  echo "PASS  no obvious secret in tracked files"
fi

KEYSTORE_FILES="$(git ls-files | grep -Ei '\.(jks|keystore|p12)$' || true)"
if [[ -n "$KEYSTORE_FILES" ]]; then
  note "keystore files are tracked: $KEYSTORE_FILES"
else
  echo "PASS  no keystore file is tracked"
fi

UNTRACKED_APK="$(git status --porcelain | grep -E '\.(apk|aab)$' || true)"
if [[ -n "$UNTRACKED_APK" ]]; then
  note "APK or AAB files are untracked in the tree; add them to .gitignore"
fi

echo "-----"
if [[ "$PROBLEMS" -ne 0 ]]; then
  echo "PR is not ready: $PROBLEMS problem(s)." >&2
  exit 1
fi
echo "PASS  PR ready: branch $BRANCH, clean tree, no secret or keystore tracked."
echo "Suggested title: Harden release signing, provider handling and rate limits"
echo "Commits:"
git log --oneline "$BASE..HEAD" 2>/dev/null || git log --oneline -10
