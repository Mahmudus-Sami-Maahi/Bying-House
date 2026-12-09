# Shared helpers for the scripts in this folder. Not run on its own.

# Every script works from infra/production, wherever it is started from.
cd "$(dirname "$0")/.." || exit 1

say() { printf '\n==> %s\n' "$*"; }
fail() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }

# Reads one value from .env without running the file as shell code.
env_value() {
  sed -n "s/^$1=//p" .env | tail -n 1 | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/"
}

require_env_file() {
  [ -f .env ] || fail "infra/production/.env is missing. Run ./scripts/init-env.sh first."
  for key in DOMAIN POSTGRES_PASSWORD SESSION_PEPPER INTERNAL_API_KEY REVALIDATE_SECRET; do
    [ -n "$(env_value "$key")" ] || fail "$key is empty in .env."
  done
}

# Lets only one copy of a script run at a time (flock is part of Ubuntu).
take_lock() {
  exec 9>"$1"
  flock -n 9 || fail "Another $2 is already running. Wait for it to finish."
}

have_certificate() {
  docker compose run --rm --no-deps --entrypoint sh certbot \
    -c 'test -f /etc/letsencrypt/live/metamax/fullchain.pem' >/dev/null 2>&1
}
