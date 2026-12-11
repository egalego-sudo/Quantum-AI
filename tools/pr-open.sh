#!/usr/bin/env bash
# Independent GitHub push and pull-request helper for QUANTUM AI.
# It never prints the token, never force-pushes, never rewrites history and
# never opens a duplicate pull request.
#
#   ./tools/pr-open.sh              # check access and show the next step
#   ./tools/pr-open.sh --execute    # push the branch and open the PR
#
# The token comes from GH_TOKEN or GITHUB_TOKEN. It is passed to curl through a
# private config file, not on the command line.
# Exit 0: ready or done. Exit 3: no usable token or no write permission.
set -Eeuo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REPO="${GITHUB_REPOSITORY:-egalego-sudo/Quantum-AI}"
BASE="${BASE:-main}"
BRANCH="$(git -C "$ROOT" rev-parse --abbrev-ref HEAD)"
TITLE="QUANTUM AI: Complete Repository Audit and Critical Repairs"
BODY_FILE="$ROOT/docs/PR-READY.md"
EXECUTE=0

for arg in "$@"; do
  case "$arg" in
    --execute) EXECUTE=1 ;;
    -h|--help) sed -n '2,14p' "$0"; exit 0 ;;
    *) echo "Unknown option: $arg" >&2; exit 2 ;;
  esac
done

TOKEN="${GH_TOKEN:-${GITHUB_TOKEN:-}}"
if [[ -z "$TOKEN" ]]; then
  echo "BLOCKED  GH_TOKEN or GITHUB_TOKEN is not set."
  echo "Needed: a fine-grained token with Contents: write and Pull requests: write on $REPO."
  echo "Store it as a project secret. Do not paste it into a file, a command or chat."
  exit 3
fi

umask 077
CURL_CFG="$(mktemp)"
trap 'rm -f "$CURL_CFG"' EXIT
printf 'header = "Authorization: Bearer %s"\n' "$TOKEN" > "$CURL_CFG"

api() {
  local method="$1" path="$2"; shift 2
  curl --silent --show-error --fail-with-body --request "$method" \
    --config "$CURL_CFG" \
    --header "Accept: application/vnd.github+json" \
    --header "X-GitHub-Api-Version: 2022-11-28" \
    "https://api.github.com$path" "$@"
}

if ! PERMISSIONS="$(api GET "/repos/$REPO" 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s);console.log(JSON.stringify(j.permissions||{}))})')"; then
  echo "BLOCKED  The token cannot read $REPO. Check the token scope and expiry."
  exit 3
fi
echo "PASS  Token can read $REPO (permissions: $PERMISSIONS)"
if ! grep -q '"push":true' <<< "$PERMISSIONS"; then
  echo "BLOCKED  The token has no push permission on $REPO."
  exit 3
fi
echo "PASS  Token has push permission"

EXISTING="$(api GET "/repos/$REPO/pulls?state=open&head=$(cut -d/ -f1 <<< "${REPO}")%3A$BRANCH" 2>/dev/null || echo '[]')"
PR_URL="$(node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const a=JSON.parse(s);console.log(a[0]?a[0].html_url:"")}catch{console.log("")}})' <<< "$EXISTING")"
if [[ -n "$PR_URL" ]]; then
  echo "PASS  An open pull request already exists: $PR_URL"
  echo "No new pull request was created."
  exit 0
fi
echo "PASS  No open pull request exists for $BRANCH"

AHEAD="$(git -C "$ROOT" rev-list --count "origin/$BASE..HEAD" 2>/dev/null || echo '?')"
echo "INFO  $AHEAD commit(s) ahead of origin/$BASE"

if [[ "$EXECUTE" -eq 0 ]]; then
  echo "DRY RUN. No push and no pull request were made."
  echo "Next commands:"
  echo "  git -C $ROOT push -u origin $BRANCH"
  echo "  ./tools/pr-open.sh --execute"
  exit 0
fi

if [[ -n "$(git -C "$ROOT" status --porcelain)" ]]; then
  echo "BLOCKED  Working tree is not clean. Commit or stash the changes first."
  exit 3
fi

git -C "$ROOT" push -u origin "$BRANCH"
echo "PASS  Branch pushed: $BRANCH"

BODY="$(cat "$BODY_FILE")"
BODY_JSON="$(node -e 'process.stdout.write(JSON.stringify({title:process.argv[1],head:process.argv[2],base:process.argv[3],body:process.argv[4]}))' \
  "$TITLE" "$BRANCH" "$BASE" "$BODY")"
CREATED="$(api POST "/repos/$REPO/pulls" --header "Content-Type: application/json" --data "$BODY_JSON")"
NEW_URL="$(node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).html_url||""))' <<< "$CREATED")"
echo "PASS  Pull request created: $NEW_URL"
