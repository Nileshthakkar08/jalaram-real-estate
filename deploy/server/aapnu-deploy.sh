#!/usr/bin/env bash
# AAPNU HOMES — release-based deploys of the Next.js frontend (standalone build made in CI).
# The server never installs packages or builds; it only unpacks, starts, checks and switches.
#
#   aapnu-deploy.sh deploy <release.tgz> --mode stage|live --sha <git sha> --sha256 <sum>
#       stage: unpack to releases/<YYYYMMDD-HHMMSS>, start it on a free 127.0.0.1 test port under
#              PM2, run the health checks, leave it running. Production traffic is NOT touched.
#       live:  the same, then promote it (below).
#   aapnu-deploy.sh promote <release-id>
#       Switch the Nginx frontend upstream to a healthy staged release, verify the public site,
#       roll the switch back automatically if that fails.
#   aapnu-deploy.sh rollback [release-id|legacy]
#       Put the previous (or the named) release back on the public site.
#   aapnu-deploy.sh status
#   aapnu-deploy.sh prune
#
# Settings: /var/www/jalaram/shared/deploy.conf (see deploy.conf.example). Runtime environment
# for Next.js: /var/www/jalaram/shared/frontend.env (never printed, never copied into a release).
set -Eeuo pipefail
umask 027

BASE_DIR="${AAPNU_BASE_DIR:-/var/www/jalaram}"
CONF_FILE="${AAPNU_DEPLOY_CONF:-$BASE_DIR/shared/deploy.conf}"

RELEASES_DIR="$BASE_DIR/releases"
SHARED_DIR="$BASE_DIR/shared"
SCRIPTS_DIR="$BASE_DIR/scripts"
INCOMING_DIR="$BASE_DIR/incoming"
ENV_FILE="$SHARED_DIR/frontend.env"
PUBLIC_HOST="aapnuhomes.com"
PORT_MIN=3401
PORT_MAX=3499
KEEP_RELEASES=5
KEEP_PREVIOUS_RUNNING=1
PM2_PREFIX="aapnu-web-"
MAX_MEMORY_RESTART="450M"
MAX_OLD_SPACE_MB=""      # e.g. 320: caps the Node heap of each release (empty = Node default)
MIN_RAM_MB=220           # real RAM (MemAvailable) needed to start a release
MIN_AVAILABLE_MB=400     # RAM + free swap needed to start a release
SWITCH_CMD="sudo -n /usr/local/sbin/aapnu-frontend-switch"
NODE_BIN="node"
PM2_BIN="pm2"
[[ -x /opt/aapnu-pm2/node_modules/.bin/pm2 ]] && PM2_BIN="/opt/aapnu-pm2/node_modules/.bin/pm2"
REQUIRED_ENV_KEYS="API_INTERNAL_URL NEXT_PUBLIC_SITE_URL"
# shellcheck source=/dev/null
[[ -f "$CONF_FILE" ]] && . "$CONF_FILE"

# Never run as root: root has its own PM2 with the existing production processes, and a deploy
# must neither see nor touch them. Releases run under the deploy user's own PM2 only.
if [[ $EUID -eq 0 && "${AAPNU_ALLOW_ROOT:-0}" != "1" ]]; then
  echo "aapnu-deploy.sh must run as the deploy user, not root (e.g. sudo -u deploy -H $0 ...)" >&2
  exit 1
fi
export PM2_HOME="${PM2_HOME:-$HOME/.pm2}"
MEMINFO="${AAPNU_MEMINFO:-/proc/meminfo}"

STATE_DIR="$SHARED_DIR/state"
LOG_DIR="$SHARED_DIR/logs"
LOCK_FILE="$SHARED_DIR/deploy.lock"
HEALTH="$SCRIPTS_DIR/health-check.sh"
export NODE_BIN

# ---------------------------------------------------------------- helpers
LOG_FILE=""
log() {
  local line
  line="[$(date '+%F %T')] $*"
  printf '%s\n' "$line"
  [[ -n "$LOG_FILE" ]] && printf '%s\n' "$line" >>"$LOG_FILE"
  return 0
}
die() { log "ERROR: $*"; exit 1; }

lock() {
  mkdir -p "$SHARED_DIR"
  exec 9>"$LOCK_FILE"
  flock -n 9 || die "another deploy, promote or rollback is running (lock: $LOCK_FILE)"
}

valid_id() { [[ "$1" =~ ^[0-9]{8}-[0-9]{6}$ ]]; }
# A release this script created: it carries a .release file. Anything else in releases/ (folders
# made by hand before this pipeline existed, possibly still serving the legacy site) is never
# pruned, promoted or rolled back to.
managed_id() { valid_id "$1" && [[ -f "$RELEASES_DIR/$1/.release" ]]; }

# Release metadata: releases/<id>/.release (key=value lines).
meta_get() { sed -n "s/^$2=//p" "$RELEASES_DIR/$1/.release" 2>/dev/null | tail -n 1; }
meta_set() {
  local file="$RELEASES_DIR/$1/.release"
  touch "$file"
  sed -i "/^$2=/d" "$file"
  printf '%s=%s\n' "$2" "$3" >>"$file"
}

# State: state/current and state/previous hold "<release-id|legacy> <port>".
state_get() { [[ -f "$STATE_DIR/$1" ]] && cat "$STATE_DIR/$1" || true; }
state_set() { mkdir -p "$STATE_DIR"; printf '%s %s\n' "$2" "$3" >"$STATE_DIR/$1.tmp"; mv -f "$STATE_DIR/$1.tmp" "$STATE_DIR/$1"; }

port_free() { [[ -z "$(ss -Hltn "sport = :$1" 2>/dev/null)" ]]; }

pick_port() {
  local live_port p
  live_port=$($SWITCH_CMD --show 2>/dev/null || true)
  for ((p = PORT_MIN; p <= PORT_MAX; p++)); do
    [[ "$p" == "$live_port" ]] && continue
    port_free "$p" && { echo "$p"; return 0; }
  done
  return 1
}

# Every PM2 call closes the lock descriptor: PM2 may start its daemon, and a daemon that inherited
# fd 9 would hold the deploy lock forever.
pm2_cmd() { "$PM2_BIN" "$@" 9>&-; }

# "<status> <restarts>" of a PM2 process, or "missing".
pm2_info() {
  pm2_cmd jlist 2>/dev/null | "$NODE_BIN" -e '
    let s = ""; process.stdin.on("data", (c) => (s += c)).on("end", () => {
      try {
        const list = JSON.parse(s.slice(s.indexOf("[")));
        const p = list.find((x) => x.name === process.argv[1]);
        console.log(p ? `${p.pm2_env.status} ${p.pm2_env.restart_time}` : "missing");
      } catch { console.log("missing"); }
    });' "$1"
}

pm2_names() {
  pm2_cmd jlist 2>/dev/null | "$NODE_BIN" -e '
    let s = ""; process.stdin.on("data", (c) => (s += c)).on("end", () => {
      try { for (const p of JSON.parse(s.slice(s.indexOf("[")))) if (p.name.startsWith(process.argv[1])) console.log(p.name); } catch {}
    });' "$PM2_PREFIX"
}

pm2_remove() { pm2_cmd delete "$1" >/dev/null 2>&1 || true; }

# check_memory [warn]: refuse (or, for rollbacks, only warn) when a new Node process won't fit.
check_memory() {
  local ram total
  read -r ram total < <(awk '/^MemAvailable:/ {m=$2} /^SwapFree:/ {s=$2} END {print int(m / 1024), int((m + s) / 1024)}' "$MEMINFO")
  log "memory available: ${ram} MB RAM, ${total} MB with free swap"
  if ((ram < MIN_RAM_MB || total < MIN_AVAILABLE_MB)); then
    local msg="not enough memory to start a release (need ${MIN_RAM_MB} MB RAM and ${MIN_AVAILABLE_MB} MB with swap); stop unused processes first"
    [[ "${1:-}" == "warn" ]] && { log "warning: $msg"; return 0; }
    die "$msg"
  fi
}

# Export KEY=VALUE lines of the runtime environment file. The file is read as data, not run as
# shell code, so values may contain spaces, quotes or brackets. Blank lines and # comments are
# skipped, an optional "export " is allowed, and one pair of surrounding quotes is removed.
# Without "export" it only checks the syntax. Errors name the line, never print its value.
load_env_file() {
  local mode=${1:-check} line n=0 key val
  while IFS= read -r line || [[ -n "$line" ]]; do
    n=$((n + 1))
    line=${line%$'\r'}
    [[ "$line" =~ ^[[:space:]]*(#|$) ]] && continue
    line=${line#"${line%%[![:space:]]*}"}
    [[ "$line" == export[[:space:]]* ]] && line=${line#export} && line=${line#"${line%%[![:space:]]*}"}
    [[ "$line" =~ ^[A-Za-z_][A-Za-z0-9_]*= ]] || die "$ENV_FILE line $n is not KEY=VALUE (fix it with: nano $ENV_FILE)"
    key=${line%%=*}
    val=${line#*=}
    if [[ "$val" =~ ^\"(.*)\"[[:space:]]*$ || "$val" =~ ^\'(.*)\'[[:space:]]*$ ]]; then
      val=${BASH_REMATCH[1]}
    else
      # Unquoted: " #" starts a comment, and trailing spaces are dropped (as in .env files).
      [[ "$val" =~ ^(.*[^[:space:]])?[[:space:]]+\#.*$ ]] && val=${BASH_REMATCH[1]}
      val=${val%"${val##*[![:space:]]}"}
    fi
    [[ "$mode" == "export" ]] && export "$key=$val"
  done <"$ENV_FILE"
  return 0
}

check_env_file() {
  [[ -r "$ENV_FILE" ]] || die "runtime environment file $ENV_FILE is missing (see docs/DEPLOYMENT.md, server preparation)"
  local owner mode
  read -r owner mode < <(stat -c '%U %a' "$ENV_FILE")
  [[ "$owner" == "$(id -un)" ]] || die "$ENV_FILE must be owned by $(id -un) (it is owned by $owner)"
  ((8#$mode & 8#077)) && die "$ENV_FILE must not be readable by others: chmod 600 $ENV_FILE"
  local key
  for key in $REQUIRED_ENV_KEYS; do
    grep -qE "^[[:space:]]*(export[[:space:]]+)?$key=.+" "$ENV_FILE" || die "$ENV_FILE has no value for $key"
  done
  grep -qE '^[[:space:]]*(export[[:space:]]+)?API_INTERNAL_KEY=.+' "$ENV_FILE" || log "note: API_INTERNAL_KEY is not set; server-side rendering may be rate limited by the API"
  load_env_file check
}

require_tools() {
  local t
  for t in curl tar flock ss sha256sum "$NODE_BIN" "$PM2_BIN"; do
    command -v "$t" >/dev/null 2>&1 || die "required tool not found: $t"
  done
}

install_scripts() {
  local src
  src="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  [[ "$src" == "$SCRIPTS_DIR" ]] && return 0
  mkdir -p "$SCRIPTS_DIR"
  local f
  for f in aapnu-deploy.sh health-check.sh rollback.sh; do
    if [[ -f "$src/$f" ]]; then install -m 0750 "$src/$f" "$SCRIPTS_DIR/$f"; fi
  done
  log "installed deploy scripts into $SCRIPTS_DIR"
}

# Start a release under PM2 on 127.0.0.1:<port> with the shared runtime environment.
start_release() {
  local id=$1 port=$2 name="$PM2_PREFIX$1"
  pm2_remove "$name"
  (
    load_env_file export
    export PORT="$port" HOSTNAME="127.0.0.1" NODE_ENV="production" NEXT_TELEMETRY_DISABLED=1
    if [[ -n "$MAX_OLD_SPACE_MB" ]]; then export NODE_OPTIONS="--max-old-space-size=$MAX_OLD_SPACE_MB"; fi
    cd "$RELEASES_DIR/$id" || exit 1
    pm2_cmd start server.js --name "$name" --cwd "$RELEASES_DIR/$id" --time \
      --max-memory-restart "$MAX_MEMORY_RESTART" --update-env >/dev/null
  ) || die "could not start $name under PM2 (exit $?)"
  meta_set "$id" port "$port"
  meta_set "$id" pm2 "$name"
}

# Online, listening, not crash-looping, and (for a fresh start) no fatal startup errors in its log.
verify_started() {
  local id=$1 port=$2 fresh=${3:-1} name="$PM2_PREFIX$1" i info restarts
  for ((i = 0; i < 40; i++)); do
    info=$(pm2_info "$name")
    if [[ "$info" == online* ]] && ! port_free "$port"; then break; fi
    sleep 1
  done
  info=$(pm2_info "$name")
  [[ "$info" == online* ]] || die "PM2 process $name is not online ($info)"
  ! port_free "$port" || die "$name is online but nothing listens on 127.0.0.1:$port"
  restarts=${info#online }
  sleep 3
  info=$(pm2_info "$name")
  [[ "$info" == "online $restarts" ]] || die "PM2 process $name restarted or stopped during startup ($info)"
  if [[ "$fresh" == "1" ]]; then
    local fatal
    fatal=$(pm2_cmd logs "$name" --nostream --raw --lines 80 2>/dev/null |
      grep -E 'EADDRINUSE|Cannot find module|SyntaxError|uncaughtException|Error: listen|FATAL|ERR_' | head -n 5 || true)
    if [[ -n "$fatal" ]]; then
      log "startup errors in $name:"
      printf '%s\n' "$fatal"
      die "release $id logged fatal startup errors"
    fi
  fi
  log "PM2 process $name online on 127.0.0.1:$port"
}

# ---------------------------------------------------------------- deploy
DEPLOY_ID=""
DEPLOY_PHASE=""
DEPLOY_DROP=""

on_deploy_exit() {
  local rc=$?
  if ((rc != 0)) && [[ -n "$DEPLOY_ID" ]]; then
    case "$DEPLOY_PHASE" in
      starting | checking)
        log "deploy failed while $DEPLOY_PHASE: removing the new PM2 process; production was not touched"
        pm2_remove "$PM2_PREFIX$DEPLOY_ID"
        meta_set "$DEPLOY_ID" status failed
        ;;
      promoting)
        meta_set "$DEPLOY_ID" status failed
        ;;
    esac
  fi
  # The uploaded archive is not needed after the deploy, whatever the outcome.
  if [[ -n "$DEPLOY_DROP" && "$DEPLOY_DROP" == "$INCOMING_DIR/"* && -d "$DEPLOY_DROP" ]]; then
    rm -rf -- "$DEPLOY_DROP"
  fi
  exit "$rc"
}

cmd_deploy() {
  local tarball="" mode="stage" sha="unknown" sum=""
  tarball="${1:-}"
  shift || true
  while (($#)); do
    case "$1" in
      --mode) mode="$2"; shift 2 ;;
      --sha) sha="$2"; shift 2 ;;
      --sha256) sum="$2"; shift 2 ;;
      *) die "unknown option $1" ;;
    esac
  done
  [[ "$mode" == "stage" || "$mode" == "live" ]] || die "--mode must be stage or live"
  [[ -f "$tarball" ]] || die "release archive not found: $tarball"
  [[ "$sha" =~ ^[0-9a-f]{7,40}$|^unknown$ ]] || die "invalid --sha"

  lock
  mkdir -p "$RELEASES_DIR" "$LOG_DIR" "$STATE_DIR"
  DEPLOY_ID=$(date +%Y%m%d-%H%M%S)
  valid_id "$DEPLOY_ID" || die "could not create a release id"
  [[ ! -e "$RELEASES_DIR/$DEPLOY_ID" ]] || die "release $DEPLOY_ID already exists"
  LOG_FILE="$LOG_DIR/deploy-$DEPLOY_ID.log"
  if [[ "$(dirname "$tarball")" == "$INCOMING_DIR/"* ]]; then DEPLOY_DROP="$(dirname "$tarball")"; fi
  trap on_deploy_exit EXIT

  log "deploy $DEPLOY_ID (commit $sha, mode $mode)"
  install_scripts
  require_tools
  check_env_file
  [[ "$mode" == "stage" ]] || $SWITCH_CMD --show >/dev/null || die "cannot run $SWITCH_CMD (see docs/DEPLOYMENT.md, sudoers)"

  if [[ -n "$sum" ]]; then
    echo "$sum  $tarball" | sha256sum -c --quiet - || die "release archive checksum mismatch"
    log "archive checksum ok"
  fi

  # Only one staged release runs at a time: stop staged or failed ones that are not live/previous.
  local cur prev name rid
  cur=$(state_get current | awk '{print $1}')
  prev=$(state_get previous | awk '{print $1}')
  while read -r name; do
    [[ -z "$name" ]] && continue
    rid="${name#"$PM2_PREFIX"}"
    [[ "$rid" == "$cur" || "$rid" == "$prev" ]] && continue
    log "stopping earlier staged release $rid"
    pm2_remove "$name"
    if managed_id "$rid"; then meta_set "$rid" status retired; fi
  done < <(pm2_names)

  check_memory

  local rel="$RELEASES_DIR/$DEPLOY_ID"
  mkdir -p "$rel"
  meta_set "$DEPLOY_ID" status unpacking   # marks the folder as ours before anything else lands in it
  DEPLOY_PHASE="starting"
  tar -xzf "$tarball" -C "$rel" --no-same-owner --no-same-permissions
  [[ -f "$rel/server.js" && -f "$rel/.next/BUILD_ID" && -d "$rel/.next/static" && -d "$rel/public" ]] ||
    die "release archive is incomplete (needs server.js, .next/BUILD_ID, .next/static, public)"
  # Environment files never live in a release; the runtime environment comes from $ENV_FILE.
  find "$rel" -maxdepth 2 -name '.env*' -type f -delete
  local build_id
  build_id=$(cat "$rel/.next/BUILD_ID")
  meta_set "$DEPLOY_ID" sha "$sha"
  meta_set "$DEPLOY_ID" build_id "$build_id"
  meta_set "$DEPLOY_ID" created "$(date -Iseconds)"
  meta_set "$DEPLOY_ID" status starting

  local port
  port=$(pick_port) || die "no free port between $PORT_MIN and $PORT_MAX"
  log "starting release on 127.0.0.1:$port"
  start_release "$DEPLOY_ID" "$port"
  verify_started "$DEPLOY_ID" "$port"

  DEPLOY_PHASE="checking"
  if ! "$HEALTH" local "$port" | tee -a "$LOG_FILE"; then
    die "health checks failed for release $DEPLOY_ID"
  fi
  meta_set "$DEPLOY_ID" status staged
  DEPLOY_PHASE="staged"
  log "release $DEPLOY_ID (build $build_id) is healthy on 127.0.0.1:$port"

  if [[ "$mode" == "stage" ]]; then
    log "stage mode: production traffic NOT switched."
    log "  look at it:  ssh -L $port:127.0.0.1:$port <user>@<server>  then open http://localhost:$port"
    log "  go live:     $SCRIPTS_DIR/aapnu-deploy.sh promote $DEPLOY_ID"
    return 0
  fi

  DEPLOY_PHASE="promoting"
  promote "$DEPLOY_ID"
  DEPLOY_PHASE="live"
}

# ---------------------------------------------------------------- promote / rollback
# Switch Nginx to <id>; verify the public site; on failure switch back to what was live.
promote() {
  local id=$1 port name build_id info
  managed_id "$id" || die "unknown release $id (not created by this script)"
  port=$(meta_get "$id" port)
  name="$PM2_PREFIX$id"
  build_id=$(meta_get "$id" build_id)
  info=$(pm2_info "$name")
  [[ "$info" == online* ]] || die "release $id is not running ($info); deploy it again"
  "$HEALTH" local "$port" || die "release $id is not healthy on 127.0.0.1:$port; not switching"

  local live_port live_id
  live_port=$($SWITCH_CMD --show)
  [[ -n "$live_port" ]] || die "the Nginx frontend upstream is not set up yet (see docs/DEPLOYMENT.md, one-time Nginx change)"
  live_id=$(state_get current | awk '{print $1}')
  if [[ -z "$live_id" || "$(state_get current | awk '{print $2}')" != "$live_port" ]]; then
    live_id="legacy" # whatever served the site before release-based deploys (e.g. jalaram-frontend)
    # Remember it for good, so `rollback legacy` keeps working after later deploys.
    [[ -f "$STATE_DIR/legacy" ]] || state_set legacy legacy "$live_port"
  fi
  [[ "$live_port" != "$port" ]] || die "release $id is already live"

  log "switching the public site from 127.0.0.1:$live_port ($live_id) to 127.0.0.1:$port ($id)"
  $SWITCH_CMD "$port" || die "Nginx switch failed (nginx -t rejected it); production unchanged"

  if ! HEALTH_RETRIES=8 "$HEALTH" public "$PUBLIC_HOST" "$build_id"; then
    log "public checks failed after the switch: rolling back to 127.0.0.1:$live_port"
    if $SWITCH_CMD "$live_port" && "$HEALTH" public "$PUBLIC_HOST"; then
      log "rollback complete: the site is served by $live_id again"
      # Safe to free its memory now that it serves nothing; the folder stays for investigation.
      pm2_remove "$name"
    else
      log "ROLLBACK NEEDS ATTENTION: run $SCRIPTS_DIR/rollback.sh and check Nginx"
    fi
    meta_set "$id" status failed
    exit 1
  fi

  state_set previous "$live_id" "$live_port"
  state_set current "$id" "$port"
  meta_set "$id" status live
  meta_set "$id" promoted "$(date -Iseconds)"
  if valid_id "$live_id"; then meta_set "$live_id" status previous; fi
  log "release $id is live"
  retire_old
  pm2_cmd save >/dev/null 2>&1 || log "note: pm2 save failed; run it by hand so the release survives a reboot"
  prune_releases
}

# Keep only the live release (and the previous one, for instant rollback) running.
retire_old() {
  local cur prev name rid
  cur=$(state_get current | awk '{print $1}')
  prev=$(state_get previous | awk '{print $1}')
  while read -r name; do
    [[ -z "$name" ]] && continue
    rid="${name#"$PM2_PREFIX"}"
    [[ "$rid" == "$cur" ]] && continue
    if [[ "$rid" == "$prev" && "$KEEP_PREVIOUS_RUNNING" == "1" ]]; then continue; fi
    if [[ "$rid" == "$prev" ]]; then
      log "stopping previous release $rid (kept on disk; rollback restarts it)"
      pm2_cmd stop "$name" >/dev/null 2>&1 || true
      continue
    fi
    log "removing PM2 process of old release $rid"
    pm2_remove "$name"
    if managed_id "$rid"; then meta_set "$rid" status retired; fi
  done < <(pm2_names)
  return 0
}

prune_releases() {
  local cur prev keep=0 dir rid
  cur=$(state_get current | awk '{print $1}')
  prev=$(state_get previous | awk '{print $1}')
  while read -r dir; do
    rid=$(basename "$dir")
    managed_id "$rid" || continue
    if [[ "$rid" == "$cur" || "$rid" == "$prev" ]]; then continue; fi
    keep=$((keep + 1))
    ((keep <= KEEP_RELEASES)) && continue
    log "pruning release $rid"
    pm2_remove "$PM2_PREFIX$rid"
    rm -rf -- "${RELEASES_DIR:?}/$rid"
  done < <(find "$RELEASES_DIR" -mindepth 1 -maxdepth 1 -type d | sort -r)
  find "$LOG_DIR" -name '*.log' -mtime +60 -delete 2>/dev/null || true
  return 0
}

cmd_promote() {
  local id="${1:-}"
  [[ -n "$id" ]] || die "usage: aapnu-deploy.sh promote <release-id>"
  lock
  mkdir -p "$LOG_DIR"
  LOG_FILE="$LOG_DIR/promote-$id-$(date +%Y%m%d-%H%M%S).log"
  require_tools
  promote "$id"
}

cmd_rollback() {
  local target="${1:-}"
  lock
  mkdir -p "$LOG_DIR"
  LOG_FILE="$LOG_DIR/rollback-$(date +%Y%m%d-%H%M%S).log"
  require_tools

  local cur_id cur_port target_port
  read -r cur_id cur_port <<<"$(state_get current)"
  if [[ -z "$target" ]]; then
    read -r target target_port <<<"$(state_get previous)"
    [[ -n "$target" ]] || die "no previous release recorded; name one: rollback <release-id|legacy>"
  fi

  if [[ "$target" == "legacy" ]]; then
    [[ -n "${target_port:-}" ]] || target_port=$(state_get legacy | awk '{print $2}')
    [[ -n "$target_port" ]] || die "no legacy port recorded"
    # The legacy process's own /api rewrite may not reach the API; its API is checked publicly below.
    "$HEALTH" local-home "$target_port" || die "nothing healthy on legacy port $target_port; not switching"
  else
    managed_id "$target" || die "unknown release $target (not created by this script)"
    local name="$PM2_PREFIX$target" info
    target_port=$(meta_get "$target" port)
    info=$(pm2_info "$name")
    if [[ "$info" != online* ]]; then
      if [[ "$info" != "missing" ]] && port_free "$target_port"; then
        check_memory warn
        # No --update-env: keep the environment the release was started with.
        log "restarting $name"
        pm2_cmd restart "$name" >/dev/null
        verify_started "$target" "$target_port" 0
      else
        check_env_file
        check_memory warn
        port_free "$target_port" || target_port=$(pick_port) || die "no free port"
        log "starting release $target on 127.0.0.1:$target_port"
        start_release "$target" "$target_port"
        verify_started "$target" "$target_port"
      fi
    fi
    "$HEALTH" local "$target_port" || die "release $target is not healthy; not switching"
  fi

  log "rolling the public site back to $target (127.0.0.1:$target_port)"
  $SWITCH_CMD "$target_port" || die "Nginx switch failed; production unchanged"
  local build_id=""
  [[ "$target" != "legacy" ]] && build_id=$(meta_get "$target" build_id)
  HEALTH_RETRIES=8 "$HEALTH" public "$PUBLIC_HOST" "$build_id" ||
    die "public checks failed after the rollback switch; check Nginx and PM2 by hand"

  if [[ -n "${cur_id:-}" ]]; then state_set previous "$cur_id" "$cur_port"; fi
  state_set current "$target" "$target_port"
  if [[ "$target" != "legacy" ]]; then meta_set "$target" status live; fi
  if valid_id "${cur_id:-}"; then meta_set "$cur_id" status previous; fi
  retire_old
  pm2_cmd save >/dev/null 2>&1 || true
  log "rollback complete: $target is live"
}

cmd_status() {
  echo "current : $(state_get current)"
  echo "previous: $(state_get previous)"
  echo "nginx frontend upstream port: $($SWITCH_CMD --show 2>/dev/null || echo '?')"
  echo
  echo "releases (newest first):"
  local dir rid
  while read -r dir; do
    rid=$(basename "$dir")
    valid_id "$rid" || continue
    if ! managed_id "$rid"; then printf '  %s  not made by this script: left alone\n' "$rid"; continue; fi
    printf '  %s  status=%-8s port=%-5s sha=%s\n' "$rid" "$(meta_get "$rid" status)" "$(meta_get "$rid" port)" "$(meta_get "$rid" sha | cut -c1-12)"
  done < <(find "$RELEASES_DIR" -mindepth 1 -maxdepth 1 -type d 2>/dev/null | sort -r)
  echo
  pm2_cmd list 2>/dev/null || true
}

case "${1:-}" in
  deploy) shift; cmd_deploy "$@" ;;
  promote) shift; cmd_promote "$@" ;;
  rollback) shift; cmd_rollback "$@" ;;
  status) cmd_status ;;
  prune) lock; prune_releases ;;
  *) sed -n '2,20p' "$0"; exit 2 ;;
esac
