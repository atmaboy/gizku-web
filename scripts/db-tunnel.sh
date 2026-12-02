#!/usr/bin/env bash
# Buka tunnel SSH ke database Gizku staging di 127.0.0.1:15433.
#
#   scripts/db-tunnel.sh         # buka di latar belakang (aman dipanggil berulang)
#   scripts/db-tunnel.sh stop    # tutup
#
# Butuh host `gizku-staging-db` di ~/.ssh/config (user `dbtunnel`, key khusus tunnel,
# LocalForward 15433 127.0.0.1:15432). Detail ada di CLAUDE.md.
set -euo pipefail

PORT=15433
HOST_ALIAS=gizku-staging-db

if [ "${1:-}" = "stop" ]; then
  pkill -f "ssh .*-N .*$HOST_ALIAS" && echo "tunnel ditutup" || echo "tunnel tidak berjalan"
  exit 0
fi

if nc -z 127.0.0.1 "$PORT" 2>/dev/null; then
  echo "tunnel sudah terbuka di 127.0.0.1:$PORT"
  exit 0
fi

ssh -f -N "$HOST_ALIAS"
for _ in 1 2 3 4 5; do
  nc -z 127.0.0.1 "$PORT" 2>/dev/null && { echo "tunnel terbuka di 127.0.0.1:$PORT"; exit 0; }
  sleep 1
done
echo "tunnel gagal dibuka"; exit 1
