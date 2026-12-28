#!/usr/bin/env bash
# AAPNU HOMES — one-time, repeatable server preparation for release-based frontend deploys.
# Run as root from a copy of the deploy/server folder. Every step checks first and skips what is
# already done, so running it again is safe.
#
#   bootstrap-server.sh check                    read-only: verify the server, change nothing
#   bootstrap-server.sh apply [--pubkey FILE]    deploy user, SSH key, folders, private PM2, switch
#                                                helper, sudo rule, PM2 boot unit, settings files
#                                                (--pubkey is required the first time)
#   bootstrap-server.sh nginx                    move the frontend proxy_pass behind the managed
#                                                upstream; traffic stays on LIVE_PORT (3300)
#   bootstrap-server.sh undo-nginx [BACKUP]      put the original site file back, remove the upstream
#
# Never: reads or copies /var/www/jalaram/project/.env, touches root's PM2 or its processes,
# restarts Laravel, PHP-FPM, MySQL or Nginx (Nginx is only reloaded after `nginx -t` passes),
# builds anything, or changes the permissions of root's PM2 installation.
set -Eeuo pipefail
umask 022

DEPLOY_USER="${DEPLOY_USER:-deploy}"
BASE_DIR="${BASE_DIR:-/var/www/jalaram}"
LIVE_PORT="${LIVE_PORT:-3300}"
RELEASE_PORTS="${RELEASE_PORTS:-3401-3499}"
PUBLIC_HOST="${PUBLIC_HOST:-aapnuhomes.com}"
SITE_FILE="${SITE_FILE:-/etc/nginx/sites-enabled/aapnu-frontend}"
NGINX_CONF="${NGINX_CONF:-/etc/nginx/nginx.conf}"
UPSTREAM_CONF="/etc/nginx/conf.d/aapnu-frontend-upstream.conf"
BACKUP_DIR="/var/backups/aapnu-nginx"
HELPER="/usr/local/sbin/aapnu-frontend-switch"
HELPER_SETTINGS="/etc/aapnu-frontend-switch.conf"
SUDOERS_FILE="/etc/sudoers.d/aapnu-deploy"
UNIT_FILE="/etc/systemd/system/pm2-$DEPLOY_USER.service"
NODE_BIN="${NODE_BIN:-/usr/bin/node}"
NPM_BIN="${NPM_BIN:-/usr/bin/npm}"
PM2_VERSION="${PM2_VERSION:-7.1.2}"
PM2_DIR="${PM2_DIR:-/opt/aapnu-pm2}"
PM2_BIN="$PM2_DIR/node_modules/.bin/pm2"
PM2_JS="$PM2_DIR/node_modules/pm2/bin/pm2"

KIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEPLOY_HOME="/home/$DEPLOY_USER"
SHARED_DIR="$BASE_DIR/shared"
ENV_FILE="$SHARED_DIR/frontend.env"
DEPLOY_CONF="$SHARED_DIR/deploy.conf"

FAILS=0
WARNS=0
info() { printf '  %s\n' "$*"; }
ok() { printf '  ok    %s\n' "$*"; }
warn() { printf '  WARN  %s\n' "$*"; WARNS=$((WARNS + 1)); }
bad() { printf '  FAIL  %s\n' "$*"; FAILS=$((FAILS + 1)); }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
step() { printf '\n== %s\n' "$*"; }
as_deploy() { (cd / && runuser -u "$DEPLOY_USER" -- env HOME="$DEPLOY_HOME" "$@"); }

[[ $EUID -eq 0 ]] || die "run as root (sudo bash $0 ...)"

# ------------------------------------------------------------------ checks
SITE_STATE=""   # unmanaged | managed

check_nginx() {
  step "Nginx"
  local out
  if out=$(nginx -t 2>&1); then ok "nginx -t passes"; else bad "nginx -t fails today; fix that first:"; printf '%s\n' "$out"; fi
  if grep -qE '^[[:space:]]*include[[:space:]]+/etc/nginx/conf\.d/\*\.conf;' "$NGINX_CONF"; then
    ok "nginx.conf includes /etc/nginx/conf.d/*.conf"
  else
    bad "nginx.conf does not include /etc/nginx/conf.d/*.conf"
  fi
  if [[ -L "$SITE_FILE" ]]; then
    bad "$SITE_FILE is a symlink; expected a regular file"
    return 0
  fi
  [[ -f "$SITE_FILE" ]] || { bad "$SITE_FILE not found"; return 0; }

  local exact managed stray
  exact=$(grep -cE "^[[:space:]]*proxy_pass[[:space:]]+http://127\.0\.0\.1:$LIVE_PORT;[[:space:]]*$" "$SITE_FILE" || true)
  managed=$(grep -cE "^[[:space:]]*proxy_pass[[:space:]]+http://aapnu_frontend;[[:space:]]*$" "$SITE_FILE" || true)
  stray=$(grep -nE "(127\.0\.0\.1|localhost):$LIVE_PORT([^0-9]|$)" "$SITE_FILE" |
    grep -cvE "^[0-9]+:[[:space:]]*proxy_pass[[:space:]]+http://127\.0\.0\.1:$LIVE_PORT;[[:space:]]*$" || true)
  if ((exact > 0 && managed == 0)); then
    SITE_STATE="unmanaged"
    ok "frontend proxy: $exact line(s) 'proxy_pass http://127.0.0.1:$LIVE_PORT;' (not yet managed)"
  elif ((exact == 0 && managed > 0)); then
    SITE_STATE="managed"
    ok "frontend proxy already uses the managed upstream ($managed line(s))"
  elif ((exact > 0 && managed > 0)); then
    bad "site file mixes 127.0.0.1:$LIVE_PORT and aapnu_frontend proxy_pass lines; review by hand"
  else
    bad "no 'proxy_pass http://127.0.0.1:$LIVE_PORT;' line in $SITE_FILE; is LIVE_PORT right?"
  fi
  ((stray == 0)) || bad "port $LIVE_PORT appears in $SITE_FILE in another form ($stray line(s)); review by hand"
  if grep -qE '^[[:space:]]*proxy_set_header[[:space:]]+Host[[:space:]]' "$SITE_FILE"; then
    ok "frontend proxy sets the Host header"
  else
    bad "no 'proxy_set_header Host' in $SITE_FILE; switching to an upstream would change the Host Next.js sees"
  fi
  if grep -q '_next' "$SITE_FILE"; then
    bad "$SITE_FILE mentions _next (static files served from disk?); review by hand"
  else
    ok "no separate /_next location"
  fi
  local clash
  clash=$(grep -rlE 'upstream[[:space:]]+aapnu_frontend([^A-Za-z0-9_]|$)' /etc/nginx 2>/dev/null | grep -vxF "$UPSTREAM_CONF" || true)
  [[ -z "$clash" ]] && ok "upstream name aapnu_frontend is free" || bad "upstream aapnu_frontend already defined in: $clash"
  local f
  for f in /etc/nginx/sites-enabled/*; do
    case "$f" in *.bak | *.backup | *.old | *.orig | *~ | *backup*) warn "$f is loaded by Nginx (everything in sites-enabled is); keep backups elsewhere" ;; esac
  done
  local code
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "http://127.0.0.1:$LIVE_PORT/" || true)
  [[ "$code" == "200" ]] && ok "production frontend answers on 127.0.0.1:$LIVE_PORT (200)" || bad "127.0.0.1:$LIVE_PORT/ answered ${code:-000}, expected 200"
}

check_system() {
  step "System"
  grep -q 'Ubuntu' /etc/os-release && ok "$(. /etc/os-release && echo "$PRETTY_NAME")" || warn "not Ubuntu"
  if [[ -x "$NODE_BIN" ]] && (cd / && runuser -u nobody -- "$NODE_BIN" -v) >/dev/null 2>&1; then
    ok "node $("$NODE_BIN" -v) at $NODE_BIN, runnable by non-root users"
  else
    bad "$NODE_BIN missing or not runnable by non-root users"
  fi
  [[ -x "$NPM_BIN" ]] && ok "npm at $NPM_BIN (used as root once, to install the deploy user's PM2)" || bad "npm not found at $NPM_BIN"
  local allow
  allow=$(sshd -T 2>/dev/null | grep -Ei '^(allowusers|allowgroups) ' || true)
  if [[ -z "$allow" ]]; then
    ok "sshd has no AllowUsers/AllowGroups restriction"
  elif grep -qw "$DEPLOY_USER" <<<"$allow"; then
    ok "sshd allows $DEPLOY_USER"
  else
    bad "sshd restricts logins ($allow); add $DEPLOY_USER before using CI"
  fi
  local ram
  ram=$(awk '/^MemAvailable:/ {print int($2 / 1024)}' /proc/meminfo)
  ((ram >= 300)) && ok "RAM available: ${ram} MB" || warn "RAM available: ${ram} MB (a release needs ~150-250 MB; the deploy user's PM2 ~40 MB)"
  local disk
  disk=$(df -Pm "$BASE_DIR" | awk 'NR == 2 {print $4}')
  ((disk >= 2048)) && ok "disk free under $BASE_DIR: ${disk} MB" || warn "disk free under $BASE_DIR: ${disk} MB"
  if [[ -d "$BASE_DIR" ]] && (cd / && runuser -u nobody -- test -x "$BASE_DIR"); then
    ok "$BASE_DIR can be entered by other users (needed by $DEPLOY_USER)"
  else
    bad "$BASE_DIR is missing or cannot be entered by other users; it needs o+x (e.g. chmod 755 $BASE_DIR) before apply"
  fi
  local lo=${RELEASE_PORTS%-*} hi=${RELEASE_PORTS#*-} busy
  busy=$(ss -Hltn 2>/dev/null | awk '{print $4}' | sed -nE 's/.*:([0-9]+)$/\1/p' | awk -v lo="$lo" -v hi="$hi" '$1 >= lo && $1 <= hi' | sort -u | tr '\n' ' ')
  [[ -z "$busy" ]] && ok "release ports $RELEASE_PORTS are free" || warn "ports in use inside $RELEASE_PORTS: $busy"
}

check_setup() {
  step "Deploy setup (what 'apply' manages)"
  id -u "$DEPLOY_USER" >/dev/null 2>&1 && ok "user $DEPLOY_USER exists" || info "missing: user $DEPLOY_USER"
  [[ -s "$DEPLOY_HOME/.ssh/authorized_keys" ]] && ok "authorized_keys present" || info "missing: SSH key for $DEPLOY_USER"
  [[ -d "$BASE_DIR/releases" ]] && ok "release folders exist" || info "missing: release folders"
  if [[ -f "$PM2_DIR/node_modules/pm2/package.json" ]]; then ok "private PM2 $("$NODE_BIN" -p "require('$PM2_DIR/node_modules/pm2/package.json').version") in $PM2_DIR"; else info "missing: private PM2 in $PM2_DIR"; fi
  [[ -x "$HELPER" ]] && ok "switch helper installed" || info "missing: $HELPER"
  [[ -f "$SUDOERS_FILE" ]] && ok "sudo rule present" || info "missing: $SUDOERS_FILE"
  [[ -f "$UNIT_FILE" ]] && ok "PM2 boot unit present" || info "missing: $UNIT_FILE"
  if [[ -f "$ENV_FILE" ]]; then
    local key
    for key in NEXT_PUBLIC_SITE_URL API_INTERNAL_URL API_INTERNAL_KEY; do
      if grep -qE "^[[:space:]]*(export[[:space:]]+)?$key=.+" "$ENV_FILE"; then ok "frontend.env: $key is set"; else info "frontend.env: $key has no value yet"; fi
    done
  else
    info "missing: $ENV_FILE"
  fi
  [[ -f "$UPSTREAM_CONF" ]] && ok "managed upstream -> 127.0.0.1:$("$HELPER" --show 2>/dev/null || echo '?')" || info "not yet: managed Nginx upstream (run 'nginx' step)"
}

cmd_check() {
  echo "Read-only check. Nothing is changed."
  check_system
  check_nginx
  check_setup
  printf '\n%s failure(s), %s warning(s)\n' "$FAILS" "$WARNS"
  ((FAILS == 0))
}

# ------------------------------------------------------------------ apply
install_if_changed() { # install_if_changed <src> <dest> <mode> <owner:group>
  if [[ -f "$2" ]] && cmp -s "$1" "$2"; then
    ok "$2 up to date"
  else
    install -m "$3" -o "${4%:*}" -g "${4#*:}" "$1" "$2"
    ok "installed $2"
  fi
}

cmd_apply() {
  local pubkey=""
  while (($#)); do
    case "$1" in
      --pubkey) pubkey="$2"; shift 2 ;;
      *) die "unknown option $1" ;;
    esac
  done
  local f
  for f in aapnu-frontend-switch aapnu-deploy.sh health-check.sh rollback.sh deploy.conf.example; do
    [[ -f "$KIT_DIR/$f" ]] || die "missing $KIT_DIR/$f (copy the whole deploy/server folder)"
  done
  check_system
  ((FAILS == 0)) || die "fix the failures above first"

  step "1. User $DEPLOY_USER"
  if id -u "$DEPLOY_USER" >/dev/null 2>&1; then
    ok "user exists"
  else
    useradd --create-home --home-dir "$DEPLOY_HOME" --shell /bin/bash --user-group "$DEPLOY_USER"
    ok "user created"
  fi
  passwd -l "$DEPLOY_USER" >/dev/null 2>&1 || true
  chmod 700 "$DEPLOY_HOME"
  ok "password login locked, home is private (700)"

  step "2. SSH key for GitHub Actions"
  install -d -m 700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$DEPLOY_HOME/.ssh"
  local keys="$DEPLOY_HOME/.ssh/authorized_keys"
  [[ -f "$keys" ]] || install -m 600 -o "$DEPLOY_USER" -g "$DEPLOY_USER" /dev/null "$keys"
  if [[ -n "$pubkey" ]]; then
    [[ -f "$pubkey" ]] || die "public key file $pubkey not found"
    ssh-keygen -l -f "$pubkey" >/dev/null 2>&1 || die "$pubkey is not a valid public key"
    [[ "$(grep -cvE '^\s*(#|$)' "$pubkey")" == "1" ]] || die "$pubkey must hold exactly one key"
    grep -qi 'PRIVATE KEY' "$pubkey" && die "$pubkey is a private key; use the .pub file"
    local blob
    blob=$(grep -vE '^\s*(#|$)' "$pubkey" | awk '{print $2}')
    if grep -qF "$blob" "$keys"; then
      ok "key already authorized"
    else
      printf 'no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty %s\n' "$(grep -vE '^\s*(#|$)' "$pubkey")" >>"$keys"
      ok "key authorized (no forwarding, no pty)"
    fi
  elif [[ -s "$keys" ]]; then
    ok "existing authorized_keys kept"
  else
    die "first run needs --pubkey <file.pub>"
  fi
  chown "$DEPLOY_USER:$DEPLOY_USER" "$keys" && chmod 600 "$keys"

  step "3. Folders under $BASE_DIR"
  [[ -d "$BASE_DIR" ]] || die "$BASE_DIR does not exist"
  for f in releases shared scripts incoming; do install -d -m 750 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$BASE_DIR/$f"; done
  for f in shared/state shared/logs; do install -d -m 700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$BASE_DIR/$f"; done
  ok "releases, shared, scripts, incoming (project/ and api/ untouched)"

  step "4. Private PM2 $PM2_VERSION for $DEPLOY_USER (root's PM2 untouched)"
  local have=""
  have=$(as_deploy "$NODE_BIN" -p "require('$PM2_DIR/node_modules/pm2/package.json').version" 2>/dev/null || true)
  if [[ "$have" == "$PM2_VERSION" ]]; then
    ok "PM2 $have already in $PM2_DIR"
  else
    local ram
    ram=$(awk '/^MemAvailable:/ {print int($2 / 1024)}' /proc/meminfo)
    ((ram >= 200)) || die "only ${ram} MB RAM available; npm needs ~200 MB to install PM2"
    info "installing pm2@$PM2_VERSION into $PM2_DIR (npm as root, no install scripts)"
    install -d -m 755 -o root -g root "$PM2_DIR"
    (cd "$PM2_DIR" && umask 022 && HOME=/root "$NPM_BIN" install --prefix "$PM2_DIR" "pm2@$PM2_VERSION" \
      --omit=dev --ignore-scripts --no-audit --no-fund --loglevel=error >/dev/null)
    chown -R root:root "$PM2_DIR"
    chmod -R u=rwX,go=rX "$PM2_DIR"
    have=$(as_deploy "$NODE_BIN" -p "require('$PM2_DIR/node_modules/pm2/package.json').version")
    [[ "$have" == "$PM2_VERSION" ]] || die "PM2 install check failed"
    ok "PM2 $have installed; readable and runnable by $DEPLOY_USER, writable only by root"
  fi

  step "5. Nginx switch helper and sudo rule"
  install_if_changed "$KIT_DIR/aapnu-frontend-switch" "$HELPER" 0755 root:root
  local tmp
  tmp=$(mktemp)
  printf '# Ports aapnu-frontend-switch may point the site at: the pre-pipeline production port and\n# the release range used by aapnu-deploy.sh (PORT_MIN-PORT_MAX).\nALLOWED_PORTS="%s %s"\n' "$LIVE_PORT" "$RELEASE_PORTS" >"$tmp"
  install_if_changed "$tmp" "$HELPER_SETTINGS" 0644 root:root
  printf '# AAPNU HOMES frontend deploys: the deploy user may run exactly one root command.\n%s ALL=(root) NOPASSWD: %s\n' "$DEPLOY_USER" "$HELPER" >"$tmp"
  visudo -cqf "$tmp" || die "generated sudoers rule failed validation"
  install_if_changed "$tmp" "$SUDOERS_FILE" 0440 root:root
  rm -f "$tmp"

  step "6. PM2 boot unit for $DEPLOY_USER (enabled, not started; root's pm2-root untouched)"
  tmp=$(mktemp)
  cat >"$tmp" <<EOF
[Unit]
Description=PM2 for $DEPLOY_USER (AAPNU HOMES frontend releases)
Documentation=https://pm2.keymetrics.io/
After=network.target

[Service]
Type=forking
User=$DEPLOY_USER
LimitNOFILE=infinity
LimitNPROC=infinity
LimitCORE=infinity
Environment=PATH=/usr/bin:/bin:/usr/local/bin
Environment=PM2_HOME=$DEPLOY_HOME/.pm2
PIDFile=$DEPLOY_HOME/.pm2/pm2.pid
Restart=on-failure
ExecStart=$PM2_JS resurrect
ExecReload=$PM2_JS reload all
ExecStop=$PM2_JS kill

[Install]
WantedBy=multi-user.target
EOF
  if [[ -f "$UNIT_FILE" ]] && cmp -s "$tmp" "$UNIT_FILE"; then
    ok "$UNIT_FILE up to date"
  else
    install -m 0644 -o root -g root "$tmp" "$UNIT_FILE"
    systemctl daemon-reload
    ok "installed $UNIT_FILE"
  fi
  rm -f "$tmp"
  systemctl enable "pm2-$DEPLOY_USER" >/dev/null 2>&1 && ok "pm2-$DEPLOY_USER enabled for boot" || warn "could not enable pm2-$DEPLOY_USER"

  step "7. Settings and scripts"
  if [[ -f "$DEPLOY_CONF" ]]; then
    ok "$DEPLOY_CONF kept"
  else
    install -m 640 -o "$DEPLOY_USER" -g "$DEPLOY_USER" /dev/null "$DEPLOY_CONF"
    cat >"$DEPLOY_CONF" <<EOF
# Written by bootstrap-server.sh for this server (1 GB RAM). See deploy.conf.example.
NODE_BIN="$NODE_BIN"
PM2_BIN="$PM2_BIN"
PUBLIC_HOST="$PUBLIC_HOST"
PORT_MIN=${RELEASE_PORTS%-*}
PORT_MAX=${RELEASE_PORTS#*-}
KEEP_RELEASES=3
KEEP_PREVIOUS_RUNNING=0
MAX_OLD_SPACE_MB=320
MAX_MEMORY_RESTART="450M"
MIN_RAM_MB=220
MIN_AVAILABLE_MB=400
EOF
    ok "wrote $DEPLOY_CONF"
  fi
  if [[ -f "$ENV_FILE" ]]; then
    ok "$ENV_FILE kept (never overwritten)"
  else
    install -m 600 -o "$DEPLOY_USER" -g "$DEPLOY_USER" /dev/null "$ENV_FILE"
    cat >"$ENV_FILE" <<'EOF'
# Runtime environment for AAPNU HOMES frontend releases. Owner deploy, mode 600.
# Fill in by hand. Never paste this file into chats, tickets or logs.
NEXT_PUBLIC_SITE_URL=https://aapnuhomes.com
# The Laravel API as the server reaches it for server-side rendering: the same value
# production uses today.
API_INTERNAL_URL=
# Must equal INTERNAL_API_KEY in the API's .env (keeps server rendering clear of rate limits).
API_INTERNAL_KEY=
EOF
    ok "created $ENV_FILE with empty values to fill in"
  fi
  for f in aapnu-deploy.sh health-check.sh rollback.sh; do
    install_if_changed "$KIT_DIR/$f" "$BASE_DIR/scripts/$f" 0750 "$DEPLOY_USER:$DEPLOY_USER"
  done

  step "Done"
  check_setup
  echo
  echo "Next: fill in $ENV_FILE as $DEPLOY_USER (see docs/DEPLOYMENT.md), then run: $0 nginx"
}

# ------------------------------------------------------------------ nginx
reload_nginx() { systemctl reload nginx; }

public_ok() {
  NODE_BIN="$NODE_BIN" HEALTH_RETRIES=4 HEALTH_INTERVAL=2 "$KIT_DIR/health-check.sh" public "$PUBLIC_HOST"
}

cmd_nginx() {
  [[ -x "$HELPER" && -f "$HELPER_SETTINGS" ]] || die "run '$0 apply' first (switch helper missing)"
  check_nginx
  ((FAILS == 0)) || die "Nginx checks failed; nothing changed"
  if [[ "$SITE_STATE" == "managed" ]]; then
    [[ -f "$UPSTREAM_CONF" ]] || die "site uses aapnu_frontend but $UPSTREAM_CONF is missing; run undo-nginx or fix by hand"
    ok "already done: upstream -> 127.0.0.1:$("$HELPER" --show)"
    return 0
  fi

  step "Backup"
  install -d -m 700 "$BACKUP_DIR"
  local stamp backup had_upstream=0
  stamp=$(date +%Y%m%d-%H%M%S)
  backup="$BACKUP_DIR/aapnu-frontend.site.$stamp"
  cp -a "$SITE_FILE" "$backup"
  [[ -f "$UPSTREAM_CONF" ]] && had_upstream=1
  ok "site file saved to $backup"

  restore() {
    echo "Restoring the original configuration..."
    cp -a "$backup" "$SITE_FILE"
    ((had_upstream == 1)) || rm -f "$UPSTREAM_CONF"
    if nginx -t >/dev/null 2>&1; then reload_nginx; echo "Restored and reloaded; traffic is on 127.0.0.1:$LIVE_PORT as before."; else nginx -t; echo "RESTORE NEEDS ATTENTION: nginx -t fails"; fi
  }

  step "Managed upstream"
  "$HELPER" "$LIVE_PORT" || die "could not create the upstream file; site file not changed"
  sed -i -E "s#^([[:space:]]*)proxy_pass[[:space:]]+http://127\.0\.0\.1:$LIVE_PORT;[[:space:]]*\$#\1proxy_pass http://aapnu_frontend;#" "$SITE_FILE"
  local out
  if ! out=$(nginx -t 2>&1); then
    printf '%s\n' "$out"
    restore
    die "nginx -t failed with the managed upstream"
  fi
  reload_nginx
  ok "site file now uses proxy_pass http://aapnu_frontend; upstream -> 127.0.0.1:$LIVE_PORT"

  step "Verify the public site (through local Nginx)"
  if ! public_ok; then
    restore
    die "public checks failed after the change"
  fi
  ok "homepage and API answer as before"
  echo
  echo "Undo at any time: $0 undo-nginx $backup"
}

cmd_undo_nginx() {
  local backup="${1:-}"
  [[ -n "$backup" ]] || backup=$(ls -1t "$BACKUP_DIR"/aapnu-frontend.site.* 2>/dev/null | head -n 1 || true)
  [[ -n "$backup" && -f "$backup" ]] || die "no site backup found in $BACKUP_DIR"
  echo "Restoring $SITE_FILE from $backup and removing $UPSTREAM_CONF"
  local keep
  keep=$(mktemp)
  cp -a "$SITE_FILE" "$keep"
  cp -a "$backup" "$SITE_FILE"
  local moved=""
  if [[ -f "$UPSTREAM_CONF" ]]; then moved="$BACKUP_DIR/aapnu-frontend-upstream.removed.$(date +%Y%m%d-%H%M%S).conf"; mv "$UPSTREAM_CONF" "$moved"; fi
  if ! nginx -t >/dev/null 2>&1; then
    nginx -t || true
    cp -a "$keep" "$SITE_FILE"
    [[ -n "$moved" ]] && mv "$moved" "$UPSTREAM_CONF"
    rm -f "$keep"
    die "nginx -t failed with the restored file; nothing changed"
  fi
  rm -f "$keep"
  reload_nginx
  ok "original site file restored and Nginx reloaded"
  public_ok && ok "public site answers" || warn "public checks failed; check Nginx and 127.0.0.1:$LIVE_PORT"
}

case "${1:-}" in
  check) cmd_check ;;
  apply) shift; cmd_apply "$@" ;;
  nginx) cmd_nginx ;;
  undo-nginx) shift; cmd_undo_nginx "$@" ;;
  *) sed -n '2,17p' "$0"; exit 2 ;;
esac
