#!/usr/bin/env bash
# Pengganti `vercel env pull`: ambil env app Gizku dari Coolify dan tulis ke .env.local.
#
#   scripts/env-pull.sh [staging|production]   (default: staging)
#
# Butuh COOLIFY_URL (mis. https://coolify.atmaji.id) dan COOLIFY_TOKEN (API token
# Coolify dengan izin read + read:sensitive). Simpan keduanya di shell, jangan di repo.
#
# Untuk staging, DATABASE_URL diarahkan ke tunnel lokal 127.0.0.1:15433
# (jalankan `scripts/db-tunnel.sh` dulu). Untuk production, DATABASE_URL tidak bisa
# dipakai dari laptop (host internal Docker) dan sengaja tidak ditulis.
set -euo pipefail

: "${COOLIFY_URL:?isi COOLIFY_URL, contoh https://coolify.atmaji.id}"
: "${COOLIFY_TOKEN:?isi COOLIFY_TOKEN (API token Coolify, izin read + read:sensitive)}"
command -v jq >/dev/null || { echo "butuh jq"; exit 1; }

TARGET="${1:-staging}"
case "$TARGET" in
  staging)    APP_UUID="lblxc0fbwqavjyfhiyrkupcm" ;;
  production) APP_UUID="8udeoyovt0sic134xh7maecx" ;;
  *) echo "pakai: scripts/env-pull.sh staging | production"; exit 1 ;;
esac

OUT="${OUT:-.env.local}"
TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT

curl -fsS -H "Authorization: Bearer $COOLIFY_TOKEN" \
  "${COOLIFY_URL%/}/api/v1/applications/$APP_UUID/envs" > "$TMP"

{
  echo "# Diisi scripts/env-pull.sh $TARGET dari Coolify, $(date '+%Y-%m-%d %H:%M'). Jangan di-commit."
  # Nilai dibungkus kutip tunggal (tanpa ekspansi), kecuali yang berisi kutip tunggal atau baris baru.
  jq -r --arg target "$TARGET" --arg sq "'" '
    .[]
    | select(.is_preview == false)
    | select(.key | startswith("NIXPACKS_") | not)
    | select(.key != "NODE_OPTIONS")
    | select(($target == "staging") or (.key != "DATABASE_URL"))
    | (.real_value // .value // "") as $v
    | if .key == "DATABASE_URL"
        then "DATABASE_URL=" + $sq + ($v | sub("@[^/@]+/"; "@127.0.0.1:15433/")) + $sq
      elif ($v | contains($sq) or contains("\n"))
        then "\(.key)=\($v | @json)"
      else "\(.key)=" + $sq + $v + $sq
      end
  ' "$TMP"
} > "$TMP.out"

if [ -f "$OUT" ]; then
  cp -p "$OUT" "${OUT%.local}.backup.local"
  echo "cadangan: ${OUT%.local}.backup.local"
fi
install -m 600 "$TMP.out" "$OUT"
rm -f "$TMP.out"
echo "OK: $OUT diisi dari Coolify ($TARGET, $(grep -c '=' "$OUT") variabel)"
