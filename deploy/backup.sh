#!/bin/sh
# Daily backup of the production data: the database and the photos/3D files.
# Kept 14 days in deploy/backups/. Schedule it with cron (crontab -e):
#   30 3 * * * /home/ubuntu/car-ai-project/deploy/backup.sh >> /home/ubuntu/backup.log 2>&1
# Copy the backups off the server from time to time (see README.md).
set -eu
cd "$(dirname "$0")"

out="backups/$(date +%Y-%m-%d)"
mkdir -p "$out"

docker compose exec -T postgres pg_dump -U carai -d carai --no-owner | gzip > "$out/carai.sql.gz"
docker run --rm -v carai_models:/models:ro -v "$PWD/$out:/backup" alpine \
  tar czf /backup/models.tgz -C /models .

find backups -mindepth 1 -maxdepth 1 -type d -mtime +14 -exec rm -rf {} +
echo "$(date) backup written to $out"
