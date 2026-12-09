#!/bin/sh
# Renews the HTTPS certificate when it is close to expiry (no-op otherwise) and
# reloads Nginx. Run daily from cron (see docs/DEPLOY-HOSTINGER.md).
set -eu
. "$(dirname "$0")/lib.sh"

docker compose run --rm certbot renew --webroot -w /var/www/certbot --quiet
docker compose exec -T nginx nginx -s reload
