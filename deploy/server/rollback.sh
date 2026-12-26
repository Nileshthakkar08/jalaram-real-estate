#!/usr/bin/env bash
# AAPNU HOMES — put the previous frontend release back on the public site.
#
#   /var/www/jalaram/scripts/rollback.sh               the previous release (state/previous)
#   /var/www/jalaram/scripts/rollback.sh <release-id>  a specific release, e.g. 20261226-143005
#   /var/www/jalaram/scripts/rollback.sh legacy        the pre-pipeline process (e.g. jalaram-frontend)
#
# The target is started if needed, health-checked on its own port first, then Nginx is switched
# (nginx -t guarded) and the public site is verified. See `aapnu-deploy.sh status` for releases.
set -Eeuo pipefail
exec "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/aapnu-deploy.sh" rollback "$@"
