#!/usr/bin/env bash
# Install the OpenFactory agents (of-chief, of-market, of-critic, of-coach, of-machines) into the local OpenClaw.
# Idempotent: safe to re-run after editing a SOUL.md or a SKILL.md.
#
# Usage (from anywhere):
#   agents/scripts/install.sh            # dry run: render + validate, change nothing
#   agents/scripts/install.sh --apply    # backup config, install, restart gateway
#   TWIN_URL=http://192.168.1.20:8000 agents/scripts/install.sh --apply   # twin on Ludo's laptop
set -euo pipefail

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
TWIN_URL="${TWIN_URL:-http://127.0.0.1:8080}"  # docker compose publishes the twin on 8080 (compose.yaml)
OPS_URL="${OPS_URL:-http://127.0.0.1:8001}"   # agents ops service (agents/ops/server.py)
OC="$HOME/.openclaw"
WS_ROOT="$OC/workspaces-openfactory"   # next to workspaces-roath and workspaces-perso
ENV_FILE="$OC/.env"
CURLRC="$OC/secrets/exa.curlrc"
# Default model: Claude Sonnet 5.5 (needs Anthropic API credits). Override with OF_MODEL=provider/model.
# List available ids: openclaw models list --all
MODEL="${OF_MODEL:-anthropic/claude-sonnet-5-5}"
APPLY=0
[[ "${1:-}" == "--apply" ]] && APPLY=1

# Windows (Git Bash): OpenClaw is a native Windows program, so the paths it stores must be C:/... paths,
# not /c/... ones. native() is a no-op on macOS and Linux.
native() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else printf '%s' "$1"; fi; }
# Binaries the agents may run (only curl). On Windows, both Git's curl and the system curl.exe.
CURL_BINS=("$(native "$(command -v curl)")")
[[ -f /c/Windows/System32/curl.exe ]] && CURL_BINS+=("C:/Windows/System32/curl.exe")
random_hex() { openssl rand -hex 32 2>/dev/null || python3 -c 'import secrets;print(secrets.token_hex(32))' 2>/dev/null || python -c 'import secrets;print(secrets.token_hex(32))'; }

RENDER="$(mktemp -d)"
trap 'rm -rf "$RENDER"' EXIT

render() {  # replace {{PLACEHOLDERS}} in a template file, print to stdout
  sed -e "s#{{TWIN_URL}}#${TWIN_URL}#g" -e "s#{{OPS_URL}}#${OPS_URL}#g" \
      -e "s#{{EXA_CURLRC}}#$(native "$CURLRC")#g" -e "s#{{HOME}}#$(native "$HOME")#g" \
      -e "s#{{WS_ROOT}}#$(native "$WS_ROOT")#g" -e "s#{{REPO}}#$(native "$REPO")#g" -e "s#{{MODEL}}#${MODEL}#g" "$1"
}

AGENTS="of-chief of-market of-critic of-coach of-machines of-maintenance"
skills_for() {
  case "$1" in
    of-chief) echo "factory-ops" ;;   # twin via MCP + factory-twin; legacy twin-api (old starter, port 8000) dropped
    of-market) echo "market-data" ;;
    of-critic) echo "" ;;            # twin via MCP + factory-twin
    of-coach) echo "run-review" ;;
    of-machines) echo "etat-machines" ;;
    of-maintenance) echo "priorisation-maintenance" ;;
  esac
}

echo "== 1. Render workspaces (MODEL=$MODEL, TWIN_URL=$TWIN_URL, OPS_URL=$OPS_URL)"
for agent in $AGENTS; do
  mkdir -p "$RENDER/$agent/skills"
  render "$REPO/agents/workspaces/$agent/SOUL.md" > "$RENDER/$agent/SOUL.md"
  render "$REPO/agents/workspaces/$agent/IDENTITY.md" > "$RENDER/$agent/IDENTITY.md"
  # Shared team charter: replaces OpenClaw's generic AGENTS.md / USER.md templates (shorter, no contradictions).
  render "$REPO/agents/workspaces/_shared/AGENTS.md" > "$RENDER/$agent/AGENTS.md"
  render "$REPO/agents/workspaces/_shared/USER.md" > "$RENDER/$agent/USER.md"
  for skill in $(skills_for "$agent"); do
    mkdir -p "$RENDER/$agent/skills/$skill"
    render "$REPO/agents/skills/$skill/SKILL.md" > "$RENDER/$agent/skills/$skill/SKILL.md"
  done
done
render "$REPO/agents/openclaw/open-factory.patch.json5" > "$RENDER/patch.json5"
if grep -rq '{{' "$RENDER"; then
  echo "ERROR: unreplaced placeholder:"; grep -rn '{{' "$RENDER"; exit 1
fi
echo "   ok"

echo "== 2. Validate config patch (dry run, nothing written)"
OF_HOOK_TOKEN="${OF_HOOK_TOKEN:-dry-run-placeholder}" \
  openclaw config patch --file "$RENDER/patch.json5" --dry-run

if [[ $APPLY -eq 0 ]]; then
  echo
  echo "Dry run OK. Nothing was changed. Re-run with --apply to install."
  exit 0
fi

echo "== 3. Backup openclaw.json"
BACKUP="$OC/openclaw.json.bak.open-factory-$(date +%Y%m%d-%H%M%S)"
cp "$OC/openclaw.json" "$BACKUP"
echo "   $BACKUP"

echo "== 4. Secrets (values never printed)"
umask 077
touch "$ENV_FILE"
if ! grep -q '^EXA_API_KEY=.' "$ENV_FILE"; then
  echo "ERROR: add EXA_API_KEY=... to $ENV_FILE first"; exit 1
fi
if ! grep -q '^OF_HOOK_TOKEN=.' "$ENV_FILE"; then
  echo "OF_HOOK_TOKEN=$(random_hex)" >> "$ENV_FILE"
  echo "   generated OF_HOOK_TOKEN"
fi
EXA_API_KEY="$(grep '^EXA_API_KEY=' "$ENV_FILE" | tail -1 | cut -d= -f2-)"
OF_HOOK_TOKEN="$(grep '^OF_HOOK_TOKEN=' "$ENV_FILE" | tail -1 | cut -d= -f2-)"
mkdir -p "$(dirname "$CURLRC")"
printf 'header = "x-api-key: %s"\n' "$EXA_API_KEY" > "$CURLRC"
chmod 600 "$ENV_FILE" "$CURLRC"
echo "   $ENV_FILE and $CURLRC (chmod 600)"

echo "== 5. Create agents (skipped if they exist)"
for agent in $AGENTS; do
  if openclaw agents list 2>/dev/null | grep -q "^- $agent\b"; then
    echo "   $agent exists"
  else
    openclaw agents add "$agent" --non-interactive --workspace "$(native "$WS_ROOT/$agent")" --model "$MODEL"
  fi
done

echo "== 6. Copy SOUL.md and skills into workspaces"
for agent in $AGENTS; do
  mkdir -p "$WS_ROOT/$agent/skills"
  for f in SOUL.md IDENTITY.md AGENTS.md USER.md; do cp "$RENDER/$agent/$f" "$WS_ROOT/$agent/$f"; done
  for skill in $(skills_for "$agent"); do
    rm -rf "$WS_ROOT/$agent/skills/$skill"
    cp -R "$RENDER/$agent/skills/$skill" "$WS_ROOT/$agent/skills/$skill"
  done
  # Ludo's twin skill (repo openclaw/), used by the agents that read the twin through MCP.
  case "$agent" in of-chief|of-critic|of-machines|of-maintenance)
    rm -rf "$WS_ROOT/$agent/skills/factory-twin"
    cp -R "$REPO/openclaw" "$WS_ROOT/$agent/skills/factory-twin" ;;
  esac
done
echo "   $WS_ROOT"

echo "== 7. Apply config patch"
openclaw config patch --file "$RENDER/patch.json5"
# The twin's MCP server (Ludo's twin), when the agent key is in ~/.openclaw/.env (never the human token).
if grep -q '^TWIN_AGENT_KEY=.' "$ENV_FILE"; then
  sed -e "s#http://127.0.0.1:8080#${TWIN_URL}#" "$REPO/agents/openclaw/twin-mcp.patch.json5" > "$RENDER/twin-mcp.json5"
  openclaw config patch --file "$RENDER/twin-mcp.json5"
  echo "   twin MCP server: ${TWIN_URL}/mcp"
else
  echo "   no TWIN_AGENT_KEY in $ENV_FILE: the agents read the twin through curl only (see shared/AGENT_INTEGRATION.md)"
fi

echo "== 8. Exec allowlist: only curl (${CURL_BINS[*]})"
for agent in $AGENTS; do
  for bin in "${CURL_BINS[@]}"; do
    openclaw approvals allowlist add --agent "$agent" "$bin"
  done
done

echo "== 9. Local .env files for the twin and the ops service (gitignored)"
AI_OFF_MARK="#ai-off# "  # written by agents/scripts/ai-mode.sh off
set_env() {  # set_env FILE KEY VALUE : replace or append, keep other lines (portable: no sed -i)
  local file="$1" key="$2" value="$3"
  touch "$file"
  # AI mode is off for this key: update the value but keep the line commented, so a re-install never
  # silently turns paid AI calls back on. "ai-mode.sh on" re-enables it.
  if grep -q "^${AI_OFF_MARK}${key}=" "$file"; then
    awk -v p="${AI_OFF_MARK}${key}=" -v v="$value" 'index($0, p) == 1 { print p v; next } { print }' "$file" > "$file.tmp" && mv "$file.tmp" "$file"
    echo "  note: ${key} kept off in ${file#"$REPO"/} (AI mode off). Run agents/scripts/ai-mode.sh on to enable it." >&2
    return
  fi
  if grep -q "^${key}=" "$file"; then
    sed "s#^${key}=.*#${key}=${value}#" "$file" > "$file.tmp" && mv "$file.tmp" "$file"
  else
    echo "${key}=${value}" >> "$file"
  fi
}
# The twin may live in this repo (twin/) or elsewhere: TWIN_ENV=/path/to/twin/.env to override.
TWIN_ENV="${TWIN_ENV:-$REPO/backend/.env}"
if [[ -d "$(dirname "$TWIN_ENV")" ]]; then
  [[ -f "$TWIN_ENV" || ! -f "$(dirname "$TWIN_ENV")/.env.example" ]] || cp "$(dirname "$TWIN_ENV")/.env.example" "$TWIN_ENV"
  # The twin (backend/twin/runner.py) reads TWIN_WAKE_URL / TWIN_WAKE_TOKEN / TWIN_WAKE_AGENT
  # and calls OpenClaw POST /hooks/wake. The OPENCLAW_HOOK_* names were never read by the twin.
  set_env "$TWIN_ENV" TWIN_WAKE_URL "${TWIN_WAKE_URL:-http://127.0.0.1:18789/hooks/wake}"
  set_env "$TWIN_ENV" TWIN_WAKE_TOKEN "$OF_HOOK_TOKEN"
  set_env "$TWIN_ENV" TWIN_WAKE_AGENT "of-chief"
  chmod 600 "$TWIN_ENV"
else
  echo "   no twin folder at $(dirname "$TWIN_ENV"): give the twin OPENCLAW_HOOK_TOKEN from $ENV_FILE"
fi
# docker compose reads the repo-root .env: the containerised twin reaches the host gateway via host.docker.internal.
COMPOSE_ENV="$REPO/.env"
set_env "$COMPOSE_ENV" TWIN_WAKE_URL "${TWIN_WAKE_URL_DOCKER:-http://host.docker.internal:18789/hooks/wake}"
set_env "$COMPOSE_ENV" TWIN_WAKE_TOKEN "$OF_HOOK_TOKEN"
set_env "$COMPOSE_ENV" TWIN_WAKE_AGENT "of-chief"
chmod 600 "$COMPOSE_ENV"
echo "   $TWIN_ENV and $COMPOSE_ENV (TWIN_WAKE_* for the twin)"
OPS_ENV="$REPO/agents/ops/.env"
set_env "$OPS_ENV" TWIN_URL "$TWIN_URL"
set_env "$OPS_ENV" OPENCLAW_HOOK_URL "http://127.0.0.1:18789/hooks/agent"
set_env "$OPS_ENV" OPENCLAW_HOOK_TOKEN "$OF_HOOK_TOKEN"
set_env "$OPS_ENV" OPENCLAW_AGENT_ID "of-chief"
chmod 600 "$OPS_ENV"
echo "   $OPS_ENV"

echo "== 10. Validate and restart gateway"
openclaw config validate
openclaw gateway restart
echo
echo "Done. Rollback: cp \"$BACKUP\" \"$OC/openclaw.json\" && openclaw gateway restart"
