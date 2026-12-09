#!/bin/sh
# Backs up the database and the uploaded images into infra/production/backups/,
# keeping 14 days. Run daily from cron (see docs/DEPLOY-HOSTINGER.md) and copy
# the backups folder off the server from time to time.
set -eu
. "$(dirname "$0")/lib.sh"

mkdir -p backups
chmod 700 backups
stamp=$(date +%Y%m%d-%H%M%S)

docker compose exec -T db pg_dump -U metamax -d metamax --format=custom > "backups/db-$stamp.dump"
docker compose exec -T api tar -czf - -C /data/media . > "backups/media-$stamp.tar.gz"

find backups -name 'db-*.dump' -mtime +14 -delete
find backups -name 'media-*.tar.gz' -mtime +14 -delete

echo "Backup done: backups/db-$stamp.dump, backups/media-$stamp.tar.gz"
