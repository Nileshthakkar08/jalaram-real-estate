#!/usr/bin/env bash
# AAPNU HOMES — frontend health checks. Prints status codes and pass/fail only, never a
# response body.
#
#   health-check.sh local <port>                  A release on 127.0.0.1:<port>: homepage, and the
#                                                 API through the release's own /api proxy.
#   health-check.sh local-home <port>             Homepage only: for the pre-pipeline (legacy)
#                                                 process, whose own /api rewrite may not point at
#                                                 the public API. The API is then checked publicly.
#   health-check.sh public <host> [build-id]      The public site through local Nginx (SNI for
#                                                 <host>, no DNS involved): homepage, API, and, when
#                                                 build-id is given, proof that this build serves it.
#
# Environment: HEALTH_RETRIES (default 20 local, 6 public), HEALTH_INTERVAL seconds (default 3),
# HEALTH_TIMEOUT per request (default 10), HEALTH_API_PATH (default /api/v1/settings/public),
# NODE_BIN (default node).
set -Eeuo pipefail

NODE_BIN="${NODE_BIN:-node}"
API_PATH="${HEALTH_API_PATH:-/api/v1/settings/public}"
TIMEOUT="${HEALTH_TIMEOUT:-10}"
INTERVAL="${HEALTH_INTERVAL:-3}"

log() { printf '[health] %s\n' "$*"; }
usage() { sed -n '2,15p' "$0" >&2; exit 2; }

CURL_EXTRA=()

# HTTP status of a URL (000 when the connection fails).
status_of() {
  local code
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time "$TIMEOUT" "${CURL_EXTRA[@]}" "$1" 2>/dev/null) || true
  printf '%s' "${code:-000}"
}

# The API answers 200 with JSON that has data.business_whatsapp (the value is never printed).
api_ok() {
  local out code body
  out=$(curl -s --max-time "$TIMEOUT" -H 'Accept: application/json' -w '\n%{http_code}' "${CURL_EXTRA[@]}" "$1" 2>/dev/null) || true
  code="${out##*$'\n'}"
  body="${out%$'\n'*}"
  if [[ "$code" != "200" ]]; then
    log "  API status $code"
    return 1
  fi
  if printf '%s' "$body" | "$NODE_BIN" -e '
    let s = ""; process.stdin.on("data", (c) => (s += c)).on("end", () => {
      try {
        const j = JSON.parse(s);
        process.exit(j && j.data && Object.prototype.hasOwnProperty.call(j.data, "business_whatsapp") ? 0 : 3);
      } catch { process.exit(4); }
    });'; then
    return 0
  fi
  log "  API answered 200 but not the expected JSON (data.business_whatsapp missing)"
  return 1
}

home_ok() {
  local code
  code=$(status_of "$1")
  [[ "$code" == "200" ]] && return 0
  log "  homepage status $code"
  return 1
}

asset_ok() {
  local code
  code=$(status_of "$1")
  [[ "$code" == "200" ]] && return 0
  log "  build asset status $code"
  return 1
}

# retry <attempts> <description> <command...>
retry() {
  local attempts=$1 what=$2 i
  shift 2
  for ((i = 1; i <= attempts; i++)); do
    if "$@"; then
      log "ok: $what"
      return 0
    fi
    ((i < attempts)) && sleep "$INTERVAL"
  done
  log "FAILED: $what (after $attempts attempts)"
  return 1
}

mode="${1:-}"
case "$mode" in
  local)
    port="${2:-}"
    [[ "$port" =~ ^[0-9]{2,5}$ ]] || usage
    base="http://127.0.0.1:$port"
    tries="${HEALTH_RETRIES:-20}"
    retry "$tries" "homepage $base/" home_ok "$base/"
    retry "$tries" "API via release proxy $base$API_PATH" api_ok "$base$API_PATH"
    ;;
  local-home)
    port="${2:-}"
    [[ "$port" =~ ^[0-9]{2,5}$ ]] || usage
    retry "${HEALTH_RETRIES:-5}" "homepage http://127.0.0.1:$port/" home_ok "http://127.0.0.1:$port/"
    ;;
  public)
    host="${2:-}"
    build_id="${3:-}"
    [[ "$host" =~ ^[A-Za-z0-9.-]+$ ]] || usage
    CURL_EXTRA=(--resolve "$host:443:127.0.0.1")
    base="https://$host"
    tries="${HEALTH_RETRIES:-6}"
    retry "$tries" "public homepage $base/" home_ok "$base/"
    retry "$tries" "public API $base$API_PATH" api_ok "$base$API_PATH"
    if [[ -n "$build_id" ]]; then
      [[ "$build_id" =~ ^[A-Za-z0-9_-]+$ ]] || usage
      retry "$tries" "public site serves build $build_id" asset_ok "$base/_next/static/$build_id/_buildManifest.js"
    fi
    ;;
  *) usage ;;
esac
