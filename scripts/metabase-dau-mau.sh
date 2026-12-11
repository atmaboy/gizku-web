#!/usr/bin/env bash
# Buat koleksi + question + dashboard "Gizku — DAU & MAU" di Metabase dari query di docs/metrics/dau-mau/.
#
#   MB_URL=https://data.atmaji.id MB_API_KEY=<key> scripts/metabase-dau-mau.sh [nama-database-di-metabase]
#
# Nama database default: "Gizku Production" (lihat Admin → Databases). Jalankan sekali; menjalankan ulang
# membuat koleksi baru (hapus/arsipkan yang lama dulu). API key jangan disimpan di repo.
set -euo pipefail
: "${MB_URL:?isi MB_URL, mis. https://data.atmaji.id}"
: "${MB_API_KEY:?isi MB_API_KEY (Admin → Settings → Authentication → API keys)}"
DB_NAME="${1:-Gizku Production}"
DIR="$(cd "$(dirname "$0")/../docs/metrics/dau-mau" && pwd)"
command -v jq >/dev/null || { echo "butuh jq" >&2; exit 1; }

api() { # api METHOD PATH [JSON]
  local out code
  out=$(curl -sS -w '\n%{http_code}' -X "$1" "$MB_URL/api$2" -H "x-api-key: $MB_API_KEY" \
    -H 'content-type: application/json' ${3:+--data "$3"})
  code=${out##*$'\n'}; out=${out%$'\n'*}
  [[ $code == 2* ]] || { echo "API $1 $2 gagal ($code): $out" >&2; exit 1; }
  printf '%s' "$out"
}

DB_ID=$(api GET /database | jq -r --arg n "$DB_NAME" '(.data // .)[] | select(.name == $n) | .id' | head -1)
if [[ -z $DB_ID ]]; then
  echo "Database \"$DB_NAME\" tidak ditemukan. Yang ada:" >&2
  api GET /database | jq -r '(.data // .)[] | "  \(.id)  \(.name)"' >&2
  exit 1
fi
echo "Database: $DB_NAME (id $DB_ID)"

COL_ID=$(api POST /collection "$(jq -n '{name: "Gizku — DAU & MAU", description: "Pengguna aktif per platform dan versi app. Query: gizku-web docs/metrics/dau-mau"}')" | jq .id)
echo "Koleksi id $COL_ID"

card() { # card NAMA DISPLAY SQL VIZ_JSON → id
  api POST /card "$(jq -n --arg name "$1" --arg display "$2" --arg sql "$3" --argjson viz "$4" \
    --argjson db "$DB_ID" --argjson col "$COL_ID" '{
      name: $name, display: $display, collection_id: $col, visualization_settings: $viz,
      dataset_query: {type: "native", database: $db, native: {query: $sql, "template-tags": {}}}
    }')" | jq .id
}

SNAP=$(cat "$DIR/01_snapshot_platform_versi.sql")
TREN=$(cat "$DIR/02_tren_harian_platform.sql")
VERSI=$(cat "$DIR/03_versi_terpasang.sql")
total() { printf 'select %s from (\n%s\n) t where platform = %s and versi = %s' "$1" "$SNAP" "'(semua)'" "'(semua)'"; }

C_DAU=$(card "DAU hari ini (semua kanal)" scalar "$(total dau)" '{}')
C_MAU=$(card "MAU 30 hari (semua kanal)" scalar "$(total mau)" '{}')
C_STK=$(card "DAU/MAU % (stickiness)" scalar "$(total '"dau/mau %"')" '{"scalar.suffix":"%"}')
C_SNAP=$(card "DAU & MAU per platform × versi" table "$SNAP" '{}')
C_VERSI=$(card "Adopsi versi app (user aktif 30 hari)" bar "$VERSI" \
  '{"graph.dimensions":["platform","versi"],"graph.metrics":["user_aktif_30_hari"],"stackable.stack_type":"normalized","graph.x_axis.title_text":"Platform","graph.y_axis.title_text":"% user"}')
C_TDAU=$(card "Tren DAU harian per platform (catat makanan)" line "$TREN" \
  '{"graph.dimensions":["tanggal","platform"],"graph.metrics":["dau"],"graph.y_axis.title_text":"DAU"}')
C_TMAU=$(card "Tren MAU rolling 30 hari per platform (catat makanan)" line "$TREN" \
  '{"graph.dimensions":["tanggal","platform"],"graph.metrics":["mau_rolling_30"],"graph.y_axis.title_text":"MAU"}')

DASH_ID=$(api POST /dashboard "$(jq -n --argjson col "$COL_ID" '{name: "Gizku — DAU & MAU", collection_id: $col,
  description: "DAU = aktif hari ini (WIB). MAU = aktif 30 hari terakhir. Aktif = app mobile terlihat (1.2.1+) atau catat makanan (Telegram/web/app lama). Tren per versi menyusul setelah sql/027."}')" | jq .id)

# Grid Metabase lebar 24 kolom.
api PUT "/dashboard/$DASH_ID" "$(jq -n \
  --argjson a "$C_DAU" --argjson b "$C_MAU" --argjson c "$C_STK" --argjson d "$C_SNAP" \
  --argjson e "$C_VERSI" --argjson f "$C_TDAU" --argjson g "$C_TMAU" '{dashcards: [
    {id: -1, card_id: $a, row: 0,  col: 0,  size_x: 8,  size_y: 3},
    {id: -2, card_id: $b, row: 0,  col: 8,  size_x: 8,  size_y: 3},
    {id: -3, card_id: $c, row: 0,  col: 16, size_x: 8,  size_y: 3},
    {id: -4, card_id: $d, row: 3,  col: 0,  size_x: 14, size_y: 8},
    {id: -5, card_id: $e, row: 3,  col: 14, size_x: 10, size_y: 8},
    {id: -6, card_id: $f, row: 11, col: 0,  size_x: 12, size_y: 7},
    {id: -7, card_id: $g, row: 11, col: 12, size_x: 12, size_y: 7}
  ]}')" >/dev/null

echo "Selesai: $MB_URL/dashboard/$DASH_ID"
