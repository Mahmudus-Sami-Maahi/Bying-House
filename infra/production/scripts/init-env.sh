#!/bin/sh
# Creates infra/production/.env from .env.example, with random secrets filled in.
# Run once on the server. It never overwrites an existing .env.
set -eu
. "$(dirname "$0")/lib.sh"

[ -f .env ] && fail ".env already exists; edit it instead (nano .env)."
command -v openssl >/dev/null 2>&1 || fail "openssl is not installed (apt install openssl)."

umask 077
cp .env.example .env
chmod 600 .env

for key in POSTGRES_PASSWORD SESSION_PEPPER INTERNAL_API_KEY REVALIDATE_SECRET; do
  value=$(openssl rand -hex 32)
  sed -i "s/^$key=\$/$key=$value/" .env
done

say "Created .env with random secrets."
echo "Now open it (nano .env) and set DOMAIN, LETSENCRYPT_EMAIL and, when ready, the e-mail settings."
