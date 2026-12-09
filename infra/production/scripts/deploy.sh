#!/bin/sh
# Builds the current code and (re)starts the site. Use it for the first deploy and every update:
#   git pull && ./infra/production/scripts/deploy.sh
# The database and uploaded images are kept: only containers are replaced.
set -eu
. "$(dirname "$0")/lib.sh"
require_env_file
take_lock .deploy.lock "deploy"
have_certificate || fail "No HTTPS certificate yet. Run ./scripts/get-certificate.sh first."

APP_VERSION=$(git rev-parse --short HEAD 2>/dev/null || echo manual)
export APP_VERSION

say "Building version $APP_VERSION (this takes a few minutes)"
docker compose build api web

say "Starting the database"
docker compose up -d --wait db

say "Updating the database structure (migrations)"
docker compose run --rm --no-deps api node_modules/.bin/prisma migrate deploy

say "Adding missing reference data: roles, menus, page rows (never changes existing rows)"
docker compose run --rm --no-deps api node dist/scripts/db-seed.js

say "Starting the API, the website and Nginx"
docker compose up -d --wait --remove-orphans

docker image prune -f >/dev/null

say "Done. Version $APP_VERSION is live on https://www.$(env_value DOMAIN)"
docker compose ps
