#!/bin/sh
# One-time setup after the first ./scripts/deploy.sh: loads the website content
# and creates the first admin (Owner). Asks for the admin password twice.
# Safe to run again if a step failed: content that is already loaded is skipped.
#   ./scripts/first-setup.sh you@example.com "Your Name"
# (Scripted use: pipe the password on standard input instead.)
set -eu
. "$(dirname "$0")/lib.sh"
require_env_file

[ $# -eq 2 ] || fail 'Usage: ./scripts/first-setup.sh you@example.com "Your Name"'

say "Loading the website content and page sections (refuses to run if content already exists)"
set +e
docker compose exec -T api node dist/scripts/import-content.js </dev/null
status=$?
set -e
case $status in
  0) ;;
  2) say "Content was already loaded; continuing." ;;
  *) fail "Content import failed (exit code $status). Check the message above." ;;
esac

say "Restarting the website so it shows the new content"
docker compose up -d --force-recreate --wait web </dev/null

say "Creating the admin account $1 (passwords: at least 12 characters)"
if [ -t 0 ]; then
  docker compose exec api node dist/scripts/admin-create.js --email "$1" --name "$2" --role OWNER
else
  docker compose exec -T api node dist/scripts/admin-create.js --email "$1" --name "$2" --role OWNER
fi

say "Done. Sign in at https://www.$(env_value DOMAIN)/admin"
