#!/bin/zsh
# Cloudflare temporary origins and Pages deployment commands
# https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/
# https://developers.cloudflare.com/workers/wrangler/commands/pages/
set -eu
umask 077
export PATH="/opt/homebrew/bin:$HOME/.local/bin:$PATH"
export WRANGLER_SEND_METRICS=false WRANGLER_HIDE_BANNER=true
export PUBLIC_SITE_URL=https://plasmolens.pages.dev
cd "${0:A:h}/../../.."
healthy() {
  curl -fsS --max-time 12 "$PUBLIC_SITE_URL/api/v1/health" 2>/dev/null | grep -q '"status":"ok"'
}
if healthy; then
  echo "PlasmoLens is already online at $PUBLIC_SITE_URL"
  exit 0
fi
if [[ "${1:-}" == "--check" ]]; then
  echo "API offline"
  exit 1
fi
binary="$HOME/Library/Application Support/PlasmoLens/Exhibition/cloudflared"
if [[ ! -x "$binary" ]]; then binary=$(command -v cloudflared); fi
wrangler() { npx --yes wrangler@4.174.0 "$@"; }
echo "Checking your Cloudflare login and the demo files..."
wrangler pages project list --json | grep -q '"plasmolens"' || { echo "Sign in using npx wrangler login first."; exit 1; }
[[ -f apps/web/dist/index.html && -f apps/web/dist/demo/manifest.json && -f apps/web/dist/failures/manifest.json && -f ml/outputs/models/teaching.json ]] || {
  echo "Restore the exhibition web build (build_demo.py, build_failures.py, web build) and teaching data first."; exit 1
}
work=$(mktemp -d)
api=''
tunnel=''
cleanup() {
  if [[ -n "$tunnel" ]]; then kill "$tunnel" 2>/dev/null || true; fi
  if [[ -n "$api" ]]; then kill "$api" 2>/dev/null || true; fi
  rm -f "$work/tunnel.log" "$work/key"
  rmdir "$work" 2>/dev/null || true
}
trap cleanup EXIT
trap 'exit 0' INT TERM
openssl rand -hex 32 > "$work/key"
port=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')
PROXY_SECRET=$(cat "$work/key") CLIENT_IP_HEADER=x-client-ip .venv/bin/uvicorn plasmolens_api.main:app --port "$port" --host 127.0.0.1 --workers 1 --ws-max-size 4096 --no-access-log &
api=$!
"$binary" tunnel --no-autoupdate --url "http://127.0.0.1:$port" >"$work/tunnel.log" 2>&1 &
tunnel=$!
echo "Waiting for Cloudflare DNS. This can take several minutes."
ready=''
for i in {1..90}; do
  kill -0 "$api" && kill -0 "$tunnel" || { echo "Local service stopped."; exit 1; }
  origin=$(grep -Eo 'https://[a-z0-9-]+\.trycloudflare\.com' "$work/tunnel.log" |head -1)
  if [[ -n "$origin" ]] && printf 'header = "X-Proxy-Secret: %s"\n' "$(cat "$work/key")" |
    curl --config - --max-time 6 -fsS "$origin/api/v1/health" 2>/dev/null |grep -q '"status":"ok"'; then
    ready=1
    break
  fi
  sleep 5
done
[[ -n "$ready" ]] || { echo "Tunnel unavailable. Please reopen this shortcut."; exit 1; }
cd apps/web
printf '{"PLASMOLENS_API":"%s","PROXY_SECRET":"%s"}\n' "$origin" "$(cat "$work/key")" |
  wrangler pages secret bulk --project-name plasmolens
wrangler pages deploy dist --project-name plasmolens --branch main --commit-dirty=true --commit-message "Reconnect exhibition API"
for i in {1..24}; do
  if healthy; then
    echo "Online at $PUBLIC_SITE_URL. Leave this window open. Press Control-C to end the demo."
    while kill -0 "$api" && kill -0 "$tunnel"; do sleep 5; done
    echo "Connection ended. Reopen this shortcut to reconnect."
    exit 1
  fi
  sleep 5
done
echo "Public health check failed. Please reopen this shortcut."
exit 1
