#!/usr/bin/env bash
# Runs the HQ 24/7 on a small Ubuntu server, reachable only from the owner's own devices (Tailscale).
#   sudo bash hq.sh setup    first-time install (safe to run again)
#   sudo hq import           receive .env + data sent by move-to-cloud.bat, then start
#   sudo hq update           newest version, data kept
#   sudo hq status | logs
set -euo pipefail

REPO="${HQ_REPO:-https://github.com/wbbonds2-svg/automations.git}"
BRANCH="${HQ_BRANCH:-claude/ai-company-dashboard-2ct98s}"
APP="${HQ_APP_DIR:-/opt/loopwright}"
HQ="$APP/hq"
SVC=loopwright-hq
RUN_USER="${HQ_USER:-hq}"
UNIT="${HQ_UNIT:-/etc/systemd/system/$SVC.service}"

say() { printf '\n==> %s\n' "$*"; }
die() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }
as_hq() { runuser -u "$RUN_USER" -- env HOME="$APP" "$@"; }

node_ok() { command -v node >/dev/null && node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)'; }
dns_name() { tailscale status --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write((JSON.parse(s).Self.DNSName||"").replace(/\.$/,"")))'; }

set_env() { # set_env KEY VALUE: replace or append in .env
  local f="$HQ/.env" tmp
  tmp="$(mktemp)"
  grep -v "^$1=" "$f" > "$tmp" || true
  printf '%s=%s\n' "$1" "$2" >> "$tmp"
  cat "$tmp" > "$f"; rm -f "$tmp"
}

write_unit() {
  cat > "$UNIT" <<UNITEOF
[Unit]
Description=Loopwright HQ (dashboard + agents)
After=network-online.target
Wants=network-online.target
ConditionPathExists=$HQ/.env
StartLimitIntervalSec=0

[Service]
User=$RUN_USER
WorkingDirectory=$HQ
ExecStart=$(command -v node) src/start.js
Restart=always
RestartSec=20
NoNewPrivileges=true
ProtectSystem=full
ProtectHome=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNITEOF
}

fetch_code() {
  if [ -d "$APP/.git" ]; then
    as_hq git -C "$APP" fetch -q --depth 1 origin "$BRANCH"
    as_hq git -C "$APP" reset -q --hard FETCH_HEAD
  else
    as_hq git clone -q --depth 1 --branch "$BRANCH" "$REPO" "$APP"
  fi
  (cd "$HQ" && as_hq npm ci --omit=dev --no-audit --no-fund)
}

cmd_setup() {
  say "Installing basics"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -q && apt-get install -yq curl git ca-certificates
  timedatectl set-timezone America/Los_Angeles || true
  if [ "$(awk '/MemTotal/{print $2}' /proc/meminfo)" -lt 1500000 ] && ! swapon --show | grep -q .; then
    fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
    grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  fi
  if ! node_ok; then
    say "Installing Node.js"
    curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
    apt-get install -yq nodejs
    node_ok || die "Node.js 22.13+ did not install."
  fi
  id "$RUN_USER" >/dev/null 2>&1 || useradd --system --home-dir "$APP" --shell /usr/sbin/nologin "$RUN_USER"
  mkdir -p "$APP" && chown "$RUN_USER": "$APP"
  say "Downloading the HQ"
  fetch_code
  ln -sf "$HQ/cloud/hq.sh" /usr/local/bin/hq && chmod +x "$HQ/cloud/hq.sh"
  write_unit
  systemctl daemon-reload && systemctl enable "$SVC"
  command -v tailscale >/dev/null || { say "Installing Tailscale"; curl -fsSL https://tailscale.com/install.sh | sh; }
  say "Sign in to Tailscale: open the link below (same account as your PC and phone)"
  tailscale up --hostname="$SVC"
  say "Making the HQ reachable from your devices only (open the link if one appears)"
  tailscale serve --bg 4317
  say "Server ready. On the PC that has your HQ, double-click move-to-cloud.bat, then run here:  sudo hq import"
}

cmd_import() {
  local in stage file
  in="$(mktemp -d)"; stage="$(mktemp -d)"
  trap 'rm -rf "${in:-}" "${stage:-}"' EXIT
  say "Waiting for the files from move-to-cloud.bat"
  tailscale file get --wait --conflict=overwrite "$in"
  file="$in/hq-move.tgz"
  [ -f "$file" ] || die "Expected hq-move.tgz but received: $(ls "$in")"
  tar -xzf "$file" -C "$stage" --no-same-owner
  [ -s "$stage/.env" ] && [ -f "$stage/data/hq.db" ] || die "The package is missing .env or data/hq.db."
  systemctl stop "$SVC" || true
  if [ -d "$HQ/data" ]; then mv "$HQ/data" "$HQ/data.before-$(date +%Y%m%d-%H%M%S)"; fi
  cp -r "$stage/data" "$HQ/data"
  if [ -d "$stage/workspaces" ]; then mkdir -p "$HQ/workspaces" && cp -r "$stage/workspaces/." "$HQ/workspaces/"; fi
  tr -d '\r' < "$stage/.env" > "$HQ/.env"
  local url; url="https://$(dns_name)"
  set_env HOST 127.0.0.1
  set_env PORT 4317
  set_env PUBLIC_URL "$url"
  chown -R "$RUN_USER": "$HQ/.env" "$HQ/data"
  if [ -d "$HQ/workspaces" ]; then chown -R "$RUN_USER": "$HQ/workspaces"; fi
  chmod 600 "$HQ/.env"
  systemctl restart "$SVC"
  say "Checking the HQ"
  for _ in $(seq 30); do curl -fs http://127.0.0.1:4317/api/auth >/dev/null && break; sleep 1; done
  curl -fs http://127.0.0.1:4317/api/auth >/dev/null || die "The HQ did not start. Run: sudo hq logs"
  say "Your HQ is live 24/7 at: $url"
  echo "For Gmail, add this redirect URI in Google Cloud (Clients > HQ):"
  echo "  $url/api/integrations/gmail/callback"
}

cmd_update() {
  # Stop first so files are not swapped under a running HQ; come back up even if the download fails.
  systemctl stop "$SVC" || true
  trap 'systemctl start "$SVC"' EXIT
  fetch_code; write_unit; systemctl daemon-reload
  say "Updated."
}

main() {
  [ "$(id -u)" = 0 ] || die "Run with sudo."
  case "${1:-}" in
    setup) cmd_setup ;;
    import) cmd_import ;;
    update) cmd_update ;;
    status) systemctl status "$SVC" --no-pager ;;
    logs) journalctl -u "$SVC" -n 80 --no-pager ;;
    *) echo "Usage: sudo hq setup|import|update|status|logs"; exit 2 ;;
  esac
}
main "$@"
