#!/usr/bin/env bash
# Adds (or replaces) ANTHROPIC_API_KEY — and, for a personal key, the
# ANTHROPIC_WORKSPACE_ID it needs — in .env.local. That turns on the Claude
# Haiku 5.5 fallback for story writing (src/lib/ai/provider.ts).
#
#   bash ~/Documents/GitHub/ourTailTales/scripts/set-anthropic-key.sh
#
# Press Enter at the key prompt to keep the key already in .env.local.
# The key is typed at a hidden prompt, so it never lands in your shell
# history. .env.local is gitignored, so it is never committed.
set -euo pipefail

cd "$(dirname "$0")/.."
ENV_FILE=".env.local"
touch "$ENV_FILE"

current() { grep "^$1=" "$ENV_FILE" | tail -n1 | cut -d= -f2- || true; }

printf "Paste your Anthropic API key (input hidden; Enter keeps the saved one): "
read -rs KEY
echo
KEY="$(printf '%s' "$KEY" | tr -d '[:space:]')"
if [[ -z "$KEY" ]]; then
  KEY="$(current ANTHROPIC_API_KEY)"
  [[ -n "$KEY" ]] && echo "Keeping the key already in $ENV_FILE."
fi
if [[ -z "$KEY" ]]; then
  echo "No key entered. Nothing changed." >&2
  exit 1
fi
if [[ "$KEY" != sk-ant-* ]]; then
  echo "That doesn't look like an Anthropic key (they start with sk-ant-). Nothing changed." >&2
  exit 1
fi

# A personal key (sk-ant-usr-…) has to name its workspace on every request.
WORKSPACE=""
if [[ "$KEY" == sk-ant-usr-* ]]; then
  SAVED_WS="$(current ANTHROPIC_WORKSPACE_ID)"
  echo "This is a personal key, so it needs your workspace ID (starts with wrkspc_)."
  echo "Find it at https://platform.claude.com/settings/workspaces"
  printf "Workspace ID%s: " "${SAVED_WS:+ (Enter keeps $SAVED_WS)}"
  read -r WORKSPACE
  WORKSPACE="$(printf '%s' "$WORKSPACE" | tr -d '[:space:]')"
  [[ -z "$WORKSPACE" ]] && WORKSPACE="$SAVED_WS"
  if [[ "$WORKSPACE" != wrkspc_* ]]; then
    echo "Workspace IDs start with wrkspc_. Nothing changed." >&2
    exit 1
  fi
fi

# Check the key works, and that it can reach Haiku 5.5, before saving it.
echo "Checking with Anthropic..."
CHECK="$(mktemp)"
HEADERS=(-H "x-api-key: $KEY" -H "anthropic-version: 2023-06-01")
[[ -n "$WORKSPACE" ]] && HEADERS+=(-H "anthropic-workspace-id: $WORKSPACE")
STATUS="$(curl -sS -o "$CHECK" -w '%{http_code}' \
  https://api.anthropic.com/v1/models/claude-haiku-5-5 "${HEADERS[@]}" || echo "000")"
case "$STATUS" in
  200) echo "It works, and Claude Haiku 5.5 is available." ;;
  000) echo "Couldn't reach Anthropic to check; saving anyway." ;;
  *)
    echo "Anthropic refused it ($STATUS):" >&2
    sed -E 's/.*"message":"([^"]*)".*/  \1/' "$CHECK" >&2
    echo "Nothing changed." >&2
    rm -f "$CHECK"; exit 1 ;;
esac
rm -f "$CHECK"

cp "$ENV_FILE" "$ENV_FILE.bak"

# Drop any old lines, then add the new ones.
TMP="$(mktemp)"
grep -vE '^ANTHROPIC_(API_KEY|WORKSPACE_ID)=' "$ENV_FILE" > "$TMP" || true
if [[ -s "$TMP" && -n "$(tail -c1 "$TMP")" ]]; then echo >> "$TMP"; fi
printf 'ANTHROPIC_API_KEY=%s\n' "$KEY" >> "$TMP"
[[ -n "$WORKSPACE" ]] && printf 'ANTHROPIC_WORKSPACE_ID=%s\n' "$WORKSPACE" >> "$TMP"
mv "$TMP" "$ENV_FILE"
chmod 600 "$ENV_FILE"

echo "Saved to $ENV_FILE (previous version kept as $ENV_FILE.bak)."
echo "Restart 'npm run dev' so the dev server picks it up."
