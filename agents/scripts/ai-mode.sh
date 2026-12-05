#!/usr/bin/env bash
# Switch every paid AI call on or off, without deleting any key.
#   agents/scripts/ai-mode.sh off     # free: twin + web app + ops run, no Claude / Exa call
#   agents/scripts/ai-mode.sh on      # demo: agents woken by the twin, chat and web search enabled
#   agents/scripts/ai-mode.sh status
# "off" comments the lines out with a "#ai-off# " prefix; "on" removes that prefix.
# Files touched (all gitignored): .env, backend/.env, front-viz/.env.local, agents/ops/.env.
set -euo pipefail

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
MARK="#ai-off# "
# file|keys whose lines trigger a paid call
TARGETS=(
  "$REPO/.env|TWIN_WAKE_URL"                     # twin in docker -> wakes ATLAS on every alarm
  "$REPO/backend/.env|TWIN_WAKE_URL"             # twin run outside docker
  "$REPO/agents/ops/.env|OPENCLAW_HOOK_URL"      # ops service -> wakes ATLAS on technician replies
  "$REPO/front-viz/.env.local|OPENCLAW_COPILOT EXA_API_KEY"  # chat agents, Exa web search
)

state() {  # prints on / off for one file+key
  local file="$1" key="$2"
  if grep -q "^${MARK}${key}=" "$file" 2>/dev/null; then echo off
  elif grep -q "^${key}=." "$file" 2>/dev/null; then echo on
  else echo absent; fi
}

show() {
  for t in "${TARGETS[@]}"; do
    local file="${t%%|*}" keys="${t#*|}"
    for key in $keys; do printf '  %-18s %-6s %s\n' "$key" "$(state "$file" "$key")" "${file#"$REPO"/}"; done
  done
}

case "${1:-status}" in
  off)
    for t in "${TARGETS[@]}"; do
      file="${t%%|*}"; [[ -f "$file" ]] || continue
      for key in ${t#*|}; do sed -i.bak "s|^${key}=|${MARK}${key}=|" "$file" && rm -f "$file.bak"; done
    done ;;
  on)
    for t in "${TARGETS[@]}"; do
      file="${t%%|*}"; [[ -f "$file" ]] || continue
      for key in ${t#*|}; do sed -i.bak "s|^${MARK}${key}=|${key}=|" "$file" && rm -f "$file.bak"; done
    done ;;
  status) show; exit 0 ;;
  *) echo "usage: $0 on|off|status"; exit 2 ;;
esac

show
echo
echo "Restart what reads these files:"
echo "  docker compose up -d                                        # twin (re-reads .env)"
echo "  restart the ops service and the web app (npm run dev)       # they read their .env at start"
