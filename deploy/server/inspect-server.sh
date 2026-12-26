#!/usr/bin/env bash
# AAPNU HOMES — READ-ONLY inspection of the production server before setting up deployments.
# Changes nothing. Prints no secret values: env files show key names only, PM2 shows no env.
#
#   sudo bash inspect-server.sh > inspect.txt 2>&1     then share inspect.txt
set -uo pipefail

section() { printf '\n===== %s =====\n' "$*"; }
run() { printf '$ %s\n' "$*"; "$@" 2>&1 || true; }

section "system"
run lsb_release -ds
run uname -m
run free -m
run df -h /var/www
run whoami

section "node / pm2 (root PATH)"
run command -v node npm pm2
run node -v
run pm2 -v

section "pm2 processes for every user that has a PM2 home"
for home in /root /home/*; do
  [[ -d "$home/.pm2" ]] || continue
  owner=$(stat -c %U "$home")
  echo "--- PM2 of $owner ($home/.pm2)"
  sudo -u "$owner" -H bash -lc 'pm2 jlist 2>/dev/null' | node -e '
    let s = ""; process.stdin.on("data", (c) => (s += c)).on("end", () => {
      try {
        for (const p of JSON.parse(s.slice(s.indexOf("[")))) {
          const e = p.pm2_env || {};
          console.log([p.name, "status=" + e.status, "cwd=" + e.pm_cwd, "script=" + e.pm_exec_path,
            "args=" + JSON.stringify(e.args || []), "node=" + (e.node_version || "?"),
            "PORT=" + ((e.env && e.env.PORT) || (e.PORT) || "?"), "mem=" + Math.round(((p.monit || {}).memory || 0) / 1048576) + "MB"].join("  "));
        }
      } catch { console.log("(could not read pm2 jlist)"); }
    });' || true
done

section "listening ports 3000-3999 and 8000-8999"
ss -Hltnp 2>/dev/null | awk '{print $4, $6}' | grep -E ':(3[0-9]{3}|8[0-9]{3}) ' || true

section "nginx"
run nginx -v
run nginx -t
echo "--- does nginx.conf include conf.d/*.conf inside http {}?"
grep -nE 'include\s+/etc/nginx/(conf\.d|sites-enabled)' /etc/nginx/nginx.conf || true
echo "--- sites-enabled"
ls -la /etc/nginx/sites-enabled/
echo "--- conf.d"
ls -la /etc/nginx/conf.d/
for f in /etc/nginx/sites-enabled/*; do
  echo "--- $f"
  cat "$f"
done
echo "--- backups of the frontend site next to sites-available"
ls -la /etc/nginx/sites-available/ 2>/dev/null

section "directories"
run ls -la /var/www/jalaram
run ls -la /var/www/jalaram/project
run ls -la /var/www/jalaram/project/.next/standalone

section "frontend env files (KEY NAMES ONLY)"
for f in /var/www/jalaram/project/.env /var/www/jalaram/project/.env.* /var/www/jalaram/project/.next/standalone/.env*; do
  [[ -f "$f" ]] || continue
  echo "--- $f ($(stat -c '%U:%G %a' "$f"))"
  grep -vE '^\s*(#|$)' "$f" | sed -E 's/^\s*(export\s+)?([A-Za-z_][A-Za-z0-9_]*)=.*/\2=<set>/'
done

section "public checks (status codes only)"
for url in https://aapnuhomes.com/ https://aapnuhomes.com/api/v1/settings/public https://api.aapnuhomes.com/api/v1/settings/public; do
  printf '%s -> %s\n' "$url" "$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$url")"
done

section "sudo / users"
run getent passwd deploy
run ls -la /etc/sudoers.d/
