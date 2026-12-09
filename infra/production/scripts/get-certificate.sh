#!/bin/sh
# Gets the HTTPS certificate from Let's Encrypt for DOMAIN, www.DOMAIN and api.DOMAIN.
# Run once, after the DNS records point to this server. Renewals: renew-certificate.sh.
# Running it means you accept the Let's Encrypt Subscriber Agreement.
set -eu
. "$(dirname "$0")/lib.sh"
require_env_file

domain=$(env_value DOMAIN)
email=$(env_value LETSENCRYPT_EMAIL)
[ -n "$email" ] || fail "LETSENCRYPT_EMAIL is empty in .env."

if have_certificate; then
  say "A certificate already exists. Nothing to do (renewals: ./scripts/renew-certificate.sh)."
  exit 0
fi

# Let's Encrypt connects to port 80 here, so Nginx must not be using it.
# If Nginx was running, it is started again afterwards, also when the request fails.
nginx_was_running=no
docker compose ps --status running --services 2>/dev/null | grep -qx nginx && nginx_was_running=yes
restart_nginx() {
  if [ "$nginx_was_running" = yes ]; then docker compose start nginx >/dev/null 2>&1 || true; fi
}
trap restart_nginx EXIT
docker compose stop nginx >/dev/null 2>&1 || true

say "Requesting a certificate for $domain, www.$domain and api.$domain"
docker compose run --rm -p 80:80 certbot certonly --standalone \
  --cert-name metamax \
  -d "$domain" -d "www.$domain" -d "api.$domain" \
  --email "$email" --agree-tos --no-eff-email --non-interactive

say "Certificate saved. Next: ./scripts/deploy.sh"
