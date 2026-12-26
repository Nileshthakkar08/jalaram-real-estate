# Deployment & Local Development

Two applications share one public domain:

| Path on the domain | Served by |
|---|---|
| `/api/*`, `/sanctum/*`, `/storage/*` | Laravel (`api/`) via PHP-FPM |
| everything else | Next.js (`project/`) via `next start` |

Serving both from the **same origin** is what makes Sanctum cookie sessions and CSRF protection work without CORS. Do not put the API on a different domain unless you also reconfigure Sanctum, cookies and CORS.

## Requirements

    - Ubuntu 22.04/24.04
    - PHP 8.3+ with `pdo_mysql`, `mbstring`, `xml`, `curl`, `zip`, `gd` (with JPEG/PNG/WebP), `intl`, `fileinfo`, `exif` (recommended — keeps photo orientation)
    - Composer 2.x
    - Node.js 20 or 22 LTS, npm 10
    - MySQL 8.0
    - Nginx, Certbot

## Local development

### 1. Database

Any MySQL 8. The development setup used during the build is a Docker container:

```bash
docker run -d --name jalaram-mysql -p 127.0.0.1:3307:3306 \
  -e MYSQL_ROOT_PASSWORD=change-me -e MYSQL_DATABASE=jalaram \
  -e MYSQL_USER=jalaram -e MYSQL_PASSWORD=change-me \
  -v jalaram-mysql-data:/var/lib/mysql mysql:8.0 \
  --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci

# Separate database for automated tests
docker exec jalaram-mysql mysql -uroot -pchange-me -e \
  "CREATE DATABASE jalaram_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; GRANT ALL ON jalaram_test.* TO 'jalaram'@'%';"
```

### 2. API

```bash
cd api
composer install
cp .env.example .env            # set DB_* (port 3307 for the container above)
php artisan key:generate
php artisan migrate --seed      # reference data + demo data (demo only when APP_ENV=local)
php artisan storage:link
php artisan serve --port=8000
```

Demo accounts (local only, password `Password123`): `admin@jalaram.test`, `lead@jalaram.test` (team member with all permissions), `team@jalaram.test`, `owner@jalaram.test`, `owner2@jalaram.test`.

To start over: `php artisan migrate:fresh --seed` (**deletes all data in that database**).

### 3. Website

```bash
cd project
npm install
cp .env.example .env.local      # defaults point at http://127.0.0.1:8000
npm run dev                     # http://localhost:3000
```

In development, `next.config.js` proxies `/api`, `/sanctum` and `/storage` to `API_PROXY_TARGET`.

`project/.env` is left over from the Bolt/Supabase version. The app no longer uses those keys, so you can delete the file.

### 4. Checks

```bash
cd api && php artisan test                 # 51 feature/unit tests, uses jalaram_test
cd project && npm run typecheck && npm run lint && npm test && npm run build
```

`NEXT_DIST_DIR=.next-build npm run build` builds into a separate folder, so it doesn't disturb a running `npm run dev`.

## Production

### Environment — `api/.env`

```
APP_ENV=production
APP_DEBUG=false
APP_URL=https://www.your-domain.example
FRONTEND_URL=https://www.your-domain.example
APP_TIMEZONE=Asia/Kolkata

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=jalaram
DB_USERNAME=jalaram
DB_PASSWORD=<strong password>

SESSION_DRIVER=database
SESSION_SECURE_COOKIE=true
SESSION_SAME_SITE=lax
SESSION_DOMAIN=www.your-domain.example
SANCTUM_STATEFUL_DOMAINS=www.your-domain.example
TRUSTED_PROXIES=127.0.0.1

MAIL_MAILER=smtp               # needed for password reset & email verification
MAIL_HOST=... MAIL_PORT=587 MAIL_USERNAME=... MAIL_PASSWORD=...
MAIL_FROM_ADDRESS=no-reply@your-domain.example

PROPERTY_IMAGE_DISK=public     # or s3 — see "Image storage"
DEAL_DOCUMENT_DISK=local       # must remain private
QUEUE_CONNECTION=database
```

### Environment — website

The website is built in GitHub Actions and runs from release folders on the server. Some values are fixed into the build, and the rest come from `/var/www/jalaram/shared/frontend.env` on the server. See [Frontend deployments](#frontend-deployments-github-actions) for both lists. No secrets go in `NEXT_PUBLIC_*` variables.

### First deploy

```bash
# API
cd /var/www/jalaram/api
composer install --no-dev --optimize-autoloader
php artisan key:generate                     # first time only
php artisan migrate --force
php artisan db:seed --class=ReferenceDataSeeder --force   # localities, amenities, settings keys — NO demo data
php artisan storage:link
php artisan config:cache && php artisan route:cache && php artisan view:cache
sudo chown -R www-data:www-data storage bootstrap/cache

# Create the first admin (owners self-register; staff are created from /admin/users)
php artisan tinker --execute="App\Models\User::create(['name'=>'Your Name','email'=>'you@your-domain.example','phone'=>'...','password'=>'<strong password>','role'=>'admin'])->forceFill(['email_verified_at'=>now()])->save();"

```

The website is not built on the server. It is deployed by GitHub Actions, as described in [Frontend deployments](#frontend-deployments-github-actions).

`DatabaseSeeder` only runs `DevelopmentSeeder` when `APP_ENV` is local/development/testing, and `DevelopmentSeeder` refuses to run in production. Never run `migrate:fresh` on production.

### Processes

The website runs under PM2, one process per release (`aapnu-web-<release-id>`), managed by the deploy scripts. See [Frontend deployments](#frontend-deployments-github-actions).

The scheduler (expires listings hourly) needs a cron entry for `www-data`:
```
* * * * * cd /var/www/jalaram/api && php artisan schedule:run >> /dev/null 2>&1
```

A queue worker is optional, since notifications currently run synchronously. Run `php artisan queue:work --tries=3` under systemd if you later queue mail.

### Nginx

```nginx
server {
    listen 443 ssl http2;
    server_name www.your-domain.example;
    # ssl_certificate lines added by certbot

    client_max_body_size 60M;   # 10 photos × 5 MB + form data

    root /var/www/jalaram/api/public;

    # Laravel: API, Sanctum CSRF cookie, uploaded photos
    location ~ ^/(api|sanctum)/ {
        try_files $uri /index.php?$query_string;
    }
    location /storage/ {
        try_files $uri =404;
        add_header X-Content-Type-Options nosniff;
        expires 30d;
    }
    location = /index.php {
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $realpath_root/index.php;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
    }

    # Everything else: Next.js
    location / {
        proxy_pass http://aapnu_frontend;   # upstream in conf.d/aapnu-frontend-upstream.conf, switched by deploys
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

# Internal API listener for server-side rendering (API_INTERNAL_URL)
server {
    listen 127.0.0.1:8080;
    root /var/www/jalaram/api/public;
    location / { try_files $uri /index.php?$query_string; }
    location = /index.php {
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $realpath_root/index.php;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
    }
}

server { listen 80; server_name your-domain.example www.your-domain.example; return 301 https://www.your-domain.example$request_uri; }
```

### HTTPS

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.example -d www.your-domain.example
```

Keep `SESSION_SECURE_COOKIE=true` once HTTPS is live.

## Frontend deployments (GitHub Actions)

The website (`project/`) is built by GitHub Actions and deployed as release folders. The server never runs `npm install`, `npm run build` or TypeScript, because it has 1 GB of RAM.

### How it works

```
push to main ──► GitHub Actions: build job
                   npm ci → lint → type check → unit tests → next build (standalone)
                   package .next/standalone + .next/static + public → release.tgz (+ sha256)
                 deploy job
                   scp release.tgz + deploy scripts → /var/www/jalaram/incoming/<run>/
                   ssh: aapnu-deploy.sh deploy … --mode stage|live
server           lock → checksum → unpack to releases/YYYYMMDD-HHMMSS/
                   start under PM2 on a free 127.0.0.1:34xx (shared/frontend.env as its environment)
                   check: PM2 online, no crash loop, no fatal startup log lines,
                          homepage 200, /api/v1/settings/public 200 + data.business_whatsapp
                 stage mode stops here: production is untouched
                 live mode / promote:
                   aapnu-frontend-switch <port>  (rewrites only the upstream file, nginx -t, reload)
                   public check through Nginx: homepage, API, and /_next/static/<build-id>/ of THIS build
                   on failure: switch straight back to the previous port and remove the failed process
```

Laravel, PHP-FPM, the database and migrations are never touched by the pipeline.

**Files in this repository**

| File | Purpose |
|---|---|
| `.github/workflows/deploy.yml` | Build and deploy workflow (push to `main` touching `project/`, `deploy/` or the workflow; or run by hand) |
| `deploy/server/aapnu-deploy.sh` | Server side: `deploy`, `promote`, `rollback`, `status`, `prune` |
| `deploy/server/health-check.sh` | Release and public-site checks. Prints status codes only, never response bodies |
| `deploy/server/rollback.sh` | Manual rollback (wrapper around `aapnu-deploy.sh rollback`) |
| `deploy/server/aapnu-frontend-switch` | Root helper that changes the Nginx frontend upstream port, and nothing else |
| `deploy/server/deploy.conf.example` | Optional server settings (ports, memory limits, paths) |
| `deploy/server/inspect-server.sh` | Read-only server inspection, run before setting up |

**Server layout**

```
/var/www/jalaram/
  project/                 old production folder: left untouched
  api/                     Laravel: untouched
  releases/<id>/           one folder per deploy (server.js, .next/, public/, node_modules/, .release)
  shared/frontend.env      runtime environment for Next.js (chmod 600, never in a release)
  shared/deploy.conf       optional settings
  shared/state/            current, previous, legacy  ("<release-id> <port>")
  shared/logs/             deploy-*.log, promote-*.log, rollback-*.log
  scripts/                 the deploy scripts (refreshed by every deploy)
  incoming/                uploads in transit (removed after each deploy)
/etc/nginx/conf.d/aapnu-frontend-upstream.conf   only the `upstream aapnu_frontend` block
/var/backups/aapnu-nginx/                        a copy of the upstream file before every switch
```

### Environment variables

| Variable | When it is read | Where it is set |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Build (compiled into the browser bundle) and server | GitHub repository variable (default `https://aapnuhomes.com`), **and** `shared/frontend.env`; keep both the same |
| `API_PROXY_TARGET` | Build (compiled into the `/api`, `/sanctum`, `/storage` rewrites) | GitHub repository variable (default `https://api.aapnuhomes.com`) |
| `API_INTERNAL_URL` | Server (server-side rendering); also during the build, to pre-render pages | `shared/frontend.env`. For the build: variable `BUILD_API_INTERNAL_URL` (default `https://api.aapnuhomes.com`) |
| `API_INTERNAL_KEY` | Server (sent with server-side API calls so rendering isn't rate limited) | `shared/frontend.env`. Optional secret `BUILD_API_INTERNAL_KEY` for the build |
| `PORT`, `HOSTNAME`, `NODE_ENV` | Server | Set by the deploy script (`127.0.0.1`, chosen port, `production`) |

`.env` files are never committed. The workflow deletes any `.env*` from the package, and the server deletes them again after unpacking.

### GitHub setup

1. **Secrets** (Settings → Secrets and variables → Actions → *Secrets*):

   | Secret | Value |
   |---|---|
   | `DEPLOY_HOST` | the server's IP address |
   | `DEPLOY_USER` | `deploy` |
   | `DEPLOY_SSH_KEY` | the **private** key created in server step 2 (whole file, including the BEGIN/END lines) |
   | `DEPLOY_KNOWN_HOSTS` | recommended: the output of `ssh-keyscan -t ed25519 <server-ip>`, checked against the server's own `/etc/ssh/ssh_host_ed25519_key.pub`. Without it the workflow trusts whatever key it sees and logs a warning |
   | `BUILD_API_INTERNAL_KEY` | optional: the API's `INTERNAL_API_KEY`, so pre-rendering during the build isn't rate limited |

2. **Variables** (same page → *Variables*):

   | Variable | Value |
   |---|---|
   | `DEPLOY_MODE` | leave **unset** (= `stage`) until the first cutover is approved, then `live` |
   | `NEXT_PUBLIC_SITE_URL` | optional: only if the canonical domain is not `https://aapnuhomes.com` (e.g. `www.`) |
   | `API_PROXY_TARGET`, `BUILD_API_INTERNAL_URL` | optional overrides of `https://api.aapnuhomes.com` |

3. **Environment** (Settings → Environments → `production`, created by the first run): add *Required reviewers* if every deploy should wait for a person to approve it in GitHub.

### Server preparation (one time)

Run these yourself, as root or with `sudo`. Nothing here restarts Laravel, PHP-FPM or the current website.

**Step 0: inspect, and share the output before going further.**

```bash
# copy deploy/server/inspect-server.sh to the server, then:
sudo bash inspect-server.sh > ~/inspect.txt 2>&1
```

It is read-only and prints key names, never values. It shows which user owns the current PM2 processes, the Node and PM2 paths, the live `proxy_pass` line(s), whether `nginx.conf` includes `conf.d/*.conf`, whether `/_next/static` is served from disk, the free memory, and where the current production env file is. Some steps below depend on these answers.

**Step 1: deploy user**

```bash
sudo adduser --disabled-password --gecos "" deploy
sudo usermod -aG www-data deploy
```

**Step 2: SSH key for GitHub Actions** (run this on your own machine, not on the server)

```bash
ssh-keygen -t ed25519 -N "" -C "github-actions-aapnu" -f aapnu_deploy_key
# aapnu_deploy_key      → GitHub secret DEPLOY_SSH_KEY
# aapnu_deploy_key.pub  → copy it to the server, then on the server:
sudo install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
sudo tee -a /home/deploy/.ssh/authorized_keys < aapnu_deploy_key.pub
sudo chown deploy:deploy /home/deploy/.ssh/authorized_keys && sudo chmod 600 /home/deploy/.ssh/authorized_keys
```

**Step 3: Node 22 and PM2 for the deploy user**

Step 0 shows where `node` and `pm2` live. If they are system-wide (`/usr/bin/node`, `/usr/bin/pm2` or `/usr/lib/node_modules`), nothing needs installing. Check with:

```bash
sudo -u deploy -H bash -c 'node -v && pm2 -v'
```

If they are under root's nvm, the deploy user can't see them. Either install Node 22 system-wide (NodeSource) plus `sudo npm i -g pm2`, or set `NODE_BIN` / `PM2_BIN` in `shared/deploy.conf` to paths the deploy user can run.

Then make the deploy user's PM2 start on boot:

```bash
sudo env PATH="$PATH" pm2 startup systemd -u deploy --hp /home/deploy
```

**Step 4: folders**

```bash
sudo install -d -o deploy -g deploy -m 750 /var/www/jalaram/releases /var/www/jalaram/shared /var/www/jalaram/scripts /var/www/jalaram/incoming
sudo install -d -o deploy -g deploy -m 700 /var/www/jalaram/shared/state /var/www/jalaram/shared/logs
```

**Step 5: runtime environment.** Copy the values the current production process uses. Step 0 shows which file they come from (e.g. `/var/www/jalaram/project/.env.production`).

```bash
sudo install -o deploy -g deploy -m 600 /dev/null /var/www/jalaram/shared/frontend.env
sudo nano /var/www/jalaram/shared/frontend.env
#   NEXT_PUBLIC_SITE_URL=...     (same as today)
#   API_INTERNAL_URL=...         (same as today)
#   API_INTERNAL_KEY=...         (same as today, if set)
```

Do not add `PORT` or `HOSTNAME`; the deploy script sets those.

**Step 6: Nginx switch helper and its sudo rule**

```bash
sudo install -o root -g root -m 0755 deploy/server/aapnu-frontend-switch /usr/local/sbin/aapnu-frontend-switch
echo 'deploy ALL=(root) NOPASSWD: /usr/local/sbin/aapnu-frontend-switch' | sudo tee /etc/sudoers.d/aapnu-deploy
sudo chmod 440 /etc/sudoers.d/aapnu-deploy && sudo visudo -cf /etc/sudoers.d/aapnu-deploy
```

That is the only root command the deploy user can run. It accepts only a port number on which something is already listening.

**Step 7: one-time Nginx change. It moves no traffic.** Today the frontend `location /` has a fixed `proxy_pass http://127.0.0.1:<port>;` (port 3100 at the time of writing; Step 0 confirms it). Move that port into an upstream that the helper manages. Run these **only after** Step 0 confirms that:
- `nginx.conf` includes `/etc/nginx/conf.d/*.conf` inside `http {}`;
- every frontend `proxy_pass` line is exactly `proxy_pass http://127.0.0.1:3100;`, with no path after the port.

If `/_next/static` is served from a folder on disk, tell the developer first: that location must also go to the upstream.

```bash
LIVE=3100                                   # the port from Step 0
SITE=/etc/nginx/sites-enabled/aapnu-frontend
sudo cp -a "$(readlink -f $SITE)" /root/aapnu-frontend.before-upstream.$(date +%F-%H%M)
sudo /usr/local/sbin/aapnu-frontend-switch $LIVE        # creates conf.d/aapnu-frontend-upstream.conf, tests, reloads
sudo sed -i "s#proxy_pass http://127.0.0.1:$LIVE;#proxy_pass http://aapnu_frontend;#" "$(readlink -f $SITE)"
sudo grep -n 'proxy_pass' "$(readlink -f $SITE)"        # frontend lines now say http://aapnu_frontend; API/PHP lines unchanged
sudo nginx -t && sudo systemctl reload nginx
curl -s -o /dev/null -w '%{http_code}\n' https://aapnuhomes.com/                          # 200
curl -s -o /dev/null -w '%{http_code}\n' https://aapnuhomes.com/api/v1/settings/public    # 200
```

To undo: copy the backup from `/root/` back, then run `nginx -t` and `systemctl reload nginx`.

**Memory check before the first deploy:** each Next.js process uses about 150–250 MB. If Step 0 shows `jalaram-frontend-test`, `-test-2` and `-test-3` running and they aren't needed, stop them first, e.g. `pm2 stop jalaram-frontend-test-2` as their owner. A deploy refuses to start when RAM plus free swap is below 300 MB (`MIN_AVAILABLE_MB`).

### First deployment (controlled, nothing switched)

1. Leave `DEPLOY_MODE` unset. Push to `main`, or run **Actions → Deploy frontend → Run workflow** with mode `stage`.
2. In the run log, the deploy job ends with `release <id> … is healthy on 127.0.0.1:<port>` and `stage mode: production traffic NOT switched`.
3. On the server: `sudo -u deploy -H /var/www/jalaram/scripts/aapnu-deploy.sh status`.
4. Look at the new release privately: `ssh -L <port>:127.0.0.1:<port> deploy@<server-ip>`, then open `http://localhost:<port>`. Pages load. Data and API calls go through `https://api.aapnuhomes.com`; logins only work on the real domain.
5. **Cutover, once you approve it:**
   ```bash
   sudo -u deploy -H /var/www/jalaram/scripts/aapnu-deploy.sh promote <release-id>
   ```
   It switches Nginx, checks the public site and the new build ID, and switches straight back if anything fails. The old process (e.g. `jalaram-frontend` on 3100) keeps running as the `legacy` fallback.
6. Work through the verification checklist below. When you're satisfied, set `DEPLOY_MODE=live`. From then on, every push to `main` goes live automatically when its checks pass.
7. After a few good deploys, stop the legacy process and the old test processes to free memory. Keep `/var/www/jalaram/project` until you no longer need it.

### Verification checklist

- [ ] `aapnu-deploy.sh status` shows the expected release as `current`, and the Nginx upstream port matches it.
- [ ] `https://aapnuhomes.com/` loads, the 3D city works, and listings show real data.
- [ ] Login and logout work, and the dashboard loads. This checks Sanctum and cookies.
- [ ] Property photos load (`/storage/...`).
- [ ] An enquiry or the quick sell form submits.
- [ ] `https://api.aapnuhomes.com/api/v1/settings/public` returns 200.
- [ ] The SSL certificate is unchanged, and `http://` and `www.` still redirect as before.
- [ ] `pm2 logs aapnu-web-<id> --lines 50` (as deploy) shows no errors.

### Rolling back

```bash
sudo -u deploy -H /var/www/jalaram/scripts/rollback.sh                  # previous release
sudo -u deploy -H /var/www/jalaram/scripts/rollback.sh 20261226-143005  # a specific release
sudo -u deploy -H /var/www/jalaram/scripts/rollback.sh legacy           # the pre-pipeline process
```

The target is started if needed and health-checked on its own port before Nginx is switched. Then the public site is verified. The previous release stays running after each switch (`KEEP_PREVIOUS_RUNNING=1`), so rolling back to it takes seconds.

**Emergency, without the scripts:** `sudo /usr/local/sbin/aapnu-frontend-switch <port of a healthy process>`. Copies of the upstream file are kept in `/var/backups/aapnu-nginx/`.

### Monitoring

- **GitHub:** the Actions tab → Deploy frontend → the run → the *Deploy release* step.
- **Server deploy logs:** `/var/www/jalaram/shared/logs/deploy-<id>.log`, plus `promote-*` and `rollback-*`.
- **App logs:** `sudo -u deploy -H pm2 logs aapnu-web-<id>`, and `sudo -u deploy -H pm2 list`.
- **Nginx:** `/var/log/nginx/error.log`. Switch history: `ls -lt /var/backups/aapnu-nginx/`.

### Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `Repository secret … is not set` | Missing GitHub secret | Add it (see GitHub setup) |
| `Host key verification failed` | Wrong or changed `DEPLOY_KNOWN_HOSTS` | Re-check the server key fingerprint and update the secret |
| `Permission denied (publickey)` | Public key not in `/home/deploy/.ssh/authorized_keys`, or wrong permissions | Redo server step 2 |
| `required tool not found: pm2` / `node` | Not on the deploy user's PATH | Server step 3, or set `PM2_BIN` / `NODE_BIN` in `shared/deploy.conf` |
| `runtime environment file … missing` / `does not define …` | `shared/frontend.env` incomplete | Server step 5 |
| `only N MB available` | Too many Next.js processes running | Stop unused PM2 processes |
| `PM2 process … is not online` / `fatal startup errors` | The release crashes on start | `pm2 logs aapnu-web-<id>`; production was not touched |
| `API … status 502/500` on the test port | `API_PROXY_TARGET` unreachable from the server, or the API is down | `curl https://api.aapnuhomes.com/api/v1/settings/public` from the server |
| `public site serves build … 404`, then an automatic rollback | Nginx serves `/_next/static` from disk, or the upstream wasn't switched | See server step 7; check `aapnu-frontend-switch --show` |
| `cannot run sudo -n …aapnu-frontend-switch` | Sudoers rule missing | Server step 6 |
| `another deploy, promote or rollback is running` | A run is in progress (or crashed while holding the lock) | Wait; if nothing is running, `ps aux | grep aapnu-deploy` |

Failed releases stay in `releases/` (status `failed`) for investigation. The 5 newest non-live releases are kept and older ones are pruned.

### Deploying without GitHub Actions

On any machine with Node 22 (not the server):

```bash
cd project
npm ci
NODE_ENV=production API_PROXY_TARGET=https://api.aapnuhomes.com NEXT_PUBLIC_SITE_URL=https://aapnuhomes.com \
  API_INTERNAL_URL=https://api.aapnuhomes.com npm run build
rm -rf dist && mkdir -p dist/release/.next
cp -a .next/standalone/. dist/release/ && cp -a .next/static dist/release/.next/static && cp -a public dist/release/public
find dist/release -name '.env*' -type f -not -path '*/node_modules/*' -delete
tar -C dist/release -czf dist/release.tgz . && sha256sum dist/release.tgz

DROP=/var/www/jalaram/incoming/manual-$(date +%s)
ssh deploy@<server-ip> "mkdir -p $DROP/scripts"
scp dist/release.tgz deploy@<server-ip>:$DROP/
scp ../deploy/server/{aapnu-deploy.sh,health-check.sh,rollback.sh} deploy@<server-ip>:$DROP/scripts/
ssh deploy@<server-ip> "bash $DROP/scripts/aapnu-deploy.sh deploy $DROP/release.tgz --mode stage --sha $(git rev-parse HEAD) --sha256 <sum>"
```

Then promote the release, as in First deployment, step 5.

## Image storage

- **Local (`PROPERTY_IMAGE_DISK=public`)**: files are stored in `api/storage/app/public/properties/{id}/` and served at `/storage/...`. Include this folder in backups.
- **S3-compatible (`PROPERTY_IMAGE_DISK=s3`)**: works with AWS S3, Cloudflare R2, DigitalOcean Spaces or MinIO. Set the `AWS_*` variables in `api/.env`, plus `AWS_ENDPOINT` for non-AWS providers and `AWS_URL` for the public/CDN base URL. The bucket (or a CDN in front of it) must allow public reads of `properties/*`. Credentials stay on the server only.
- **Cloudinary**: not integrated. Use S3-compatible storage, or add a Cloudinary Flysystem adapter later behind the same disk setting.
- **Deal documents** are always private. Use the `local` disk, or a separate private bucket configured as its own disk. They are streamed only through the authorised download endpoint.

All uploads are validated by file content, re-encoded (which strips EXIF/GPS data) and given random filenames.

## Backups

```bash
# Nightly database dump (cron), keep 30 days
mysqldump --single-transaction --routines -u jalaram -p"$DB_PASSWORD" jalaram | gzip > /backups/jalaram-$(date +%F).sql.gz
find /backups -name 'jalaram-*.sql.gz' -mtime +30 -delete

# Files: uploaded photos and private deal documents
rsync -a /var/www/jalaram/api/storage/app/ /backups/storage/
```

Copy backups off the server, for example to an object-storage bucket. Test a restore regularly.

## Logs and monitoring

- Laravel: `api/storage/logs/laravel.log`. Set `LOG_CHANNEL=daily` and `LOG_LEVEL=warning` in production.
- Next.js: `pm2 logs aapnu-web-<release-id>` (as the deploy user). Deploy logs are in `/var/www/jalaram/shared/logs/`.
- Nginx: `/var/log/nginx/access.log`, `error.log`
- Health check: `GET /up` (Laravel). Point an uptime monitor at it and at the homepage.
- Business audit trail: `/admin/audit-logs`.

## Updating and rollback

**Website:** push to `main`. GitHub Actions builds, ships and checks the release. To roll back, see [Rolling back](#rolling-back).

**API:** this is still a manual step. The pipeline never touches Laravel, PHP-FPM or the database.

```bash
# Before updating
mysqldump ... > /backups/pre-release-$(date +%F-%H%M).sql.gz

cd /var/www/jalaram/api
git pull            # or copy the api/ folder
composer install --no-dev --optimize-autoloader && php artisan migrate --force && php artisan optimize
sudo systemctl reload php8.3-fpm
```

To roll back the API, redeploy the previous code, then restore the pre-release dump **only if** a migration changed data. Every migration has a `down()` method, but don't run `migrate:rollback` on production without a backup.

## Marketing and SEO setup (manual steps)

1. **Business details**: enter the real phone, WhatsApp, email, address, hours and any RERA registration in `/admin/settings`. The site hides anything left blank. Don't enter details you can't verify.
2. **Google Business Profile**: create or verify the listing at business.google.com, using the same name, address and phone as the website settings.
3. **Google Search Console**: verify the domain using a DNS TXT record, then submit `https://www.your-domain.example/sitemap.xml`.
4. **Analytics**: add GA4 or Plausible in `project/app/layout.tsx` after updating the privacy policy to mention it. No analytics is included by default.
5. **WhatsApp**: set `business_whatsapp` (digits with country code). Every WhatsApp button links to `wa.me` with a pre-filled message.
6. **Domain and HTTPS**: point A records for `@` and `www` at the server, then run Certbot (see above).
7. **Legal**: have the privacy policy and terms (and any GST treatment of brokerage) reviewed by a professional before launch.
