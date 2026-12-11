#!/usr/bin/env bash
# Buat question + dashboard "Gizku: DAU & MAU per platform & versi" di Metabase dari view mart
# (docs/metrics/dau-mau/analytics/30_mart.sql). View itu harus sudah ada di DB analytics.
#
#   MB_URL=https://data.atmaji.id MB_API_KEY=<key> scripts/metabase-dau-mau.sh
#
# Opsional: MB_DB="Gizku (mart)" MB_COLLECTION="Gizku". Menjalankan ulang membuat dashboard baru
# (arsipkan yang lama dulu). API key jangan disimpan di repo.
set -euo pipefail
: "${MB_URL:?isi MB_URL, mis. https://data.atmaji.id}"
: "${MB_API_KEY:?isi MB_API_KEY (Admin settings → Authentication → API keys)}"
DB_NAME="${MB_DB:-Gizku (mart)}"
COL_NAME="${MB_COLLECTION:-Gizku}"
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
[[ -n $DB_ID ]] || { echo "Database \"$DB_NAME\" tidak ditemukan" >&2; api GET /database | jq -r '(.data // .)[] | "  \(.id) \(.name)"' >&2; exit 1; }
COL_ID=$(api GET /collection | jq -r --arg n "$COL_NAME" '.[] | select(.name == $n and (.archived | not)) | .id' | head -1)
[[ -n $COL_ID ]] || { echo "Koleksi \"$COL_NAME\" tidak ditemukan" >&2; exit 1; }
echo "Database $DB_NAME (id $DB_ID), koleksi $COL_NAME (id $COL_ID)"

# Pastikan view sudah ada sebelum membuat apa pun.
api POST /dataset "$(jq -n --argjson db "$DB_ID" '{database: $db, type: "native",
  native: {query: "select count(*) from mart.platform_versi_ringkasan"}}')" \
  | jq -e '.error == null' >/dev/null || { echo "View mart.platform_versi_* belum ada. Jalankan 10/20/30_*.sql di DB analytics dulu." >&2; exit 1; }

card() { # card NAMA DISPLAY SQL VIZ_JSON [DESKRIPSI] → id
  api POST /card "$(jq -n --arg name "$1" --arg display "$2" --arg sql "$3" --argjson viz "$4" --arg desc "${5:-}" \
    --argjson db "$DB_ID" --argjson col "$COL_ID" '{
      name: $name, display: $display, collection_id: $col, visualization_settings: $viz,
      description: (if $desc == "" then null else $desc end),
      dataset_query: {type: "native", database: $db, native: {query: $sql, "template-tags": {}}}
    }')" | jq .id
}

TODAY="(now() at time zone 'Asia/Jakarta')::date"
TOTAL="from mart.platform_versi_ringkasan where platform = '(semua)' and versi = '(semua)'"
DEF="Aktif = app mobile terlihat (1.2.1+, per versi) atau mencatat makanan (Telegram/web/app lama). Data sampai kemarin; ETL jalan 01:00 WIB."

C1=$(card "DAU kemarin (semua kanal)" scalar "select dau $TOTAL" '{}' "$DEF")
C2=$(card "MAU 30 hari (semua kanal)" scalar "select mau_30_hari $TOTAL" '{}' "$DEF")
C3=$(card "Stickiness DAU/MAU" scalar "select stickiness_pct $TOTAL" '{"scalar.suffix":"%"}' "DAU kemarin dibagi MAU 30 hari.")
C4=$(card "DAU & MAU per platform × versi" table \
  "select platform, versi, dau as \"DAU kemarin\", mau_30_hari as \"MAU 30 hari\", stickiness_pct as \"DAU/MAU %\"
from mart.platform_versi_ringkasan
order by platform = '(semua)', platform, versi = '(semua)', versi like '<%', versi desc" '{}' \
  "Baris (semua) = subtotal platform / total unik. Satu user bisa tercatat di dua versi bila update di tengah periode.")
C5=$(card "Adopsi versi app (user aktif 30 hari)" bar \
  "select platform, versi, user_aktif_30_hari from mart.versi_terpasang order by platform, versi" \
  '{"graph.dimensions":["platform","versi"],"graph.metrics":["user_aktif_30_hari"],"stackable.stack_type":"normalized"}' \
  "Versi terbaru tiap user app (1.2.1+) yang aktif 30 hari; menjumlah 100% per platform.")
C6=$(card "DAU harian per platform" line \
  "select tanggal, platform, dau from mart.platform_harian where tanggal > $TODAY - 90 and tanggal < $TODAY order by tanggal" \
  '{"graph.dimensions":["tanggal","platform"],"graph.metrics":["dau"]}')
C7=$(card "MAU rolling 30 hari per platform" line \
  "select tanggal, platform, mau_rolling_30 from mart.platform_harian where tanggal > $TODAY - 90 and tanggal < $TODAY order by tanggal" \
  '{"graph.dimensions":["tanggal","platform"],"graph.metrics":["mau_rolling_30"]}')
C8=$(card "DAU harian per versi app" line \
  "select tanggal, platform || ' ' || versi as versi, dau from mart.platform_versi_harian
where platform in ('android', 'ios') and versi <> '< 1.2.1' and tanggal > $TODAY - 60 and tanggal < $TODAY order by tanggal" \
  '{"graph.dimensions":["tanggal","versi"],"graph.metrics":["dau"]}' \
  "Riwayat per versi mulai terkumpul sejak tabel core.activity_client aktif; sebelumnya hanya hari pertama/terakhir terlihat.")
C9=$(card "MAU per bulan per platform × versi" bar \
  "select bulan, platform || ' ' || versi as seri, mau from mart.platform_versi_bulanan order by bulan" \
  '{"graph.dimensions":["bulan","seri"],"graph.metrics":["mau"],"stackable.stack_type":"stacked"}' \
  "Bulan kalender WIB. Satu user yang update di tengah bulan terhitung di dua versi.")

DASH_ID=$(api POST /dashboard "$(jq -n --argjson col "$COL_ID" --arg d "$DEF" \
  '{name: "Gizku: DAU & MAU per platform & versi", collection_id: $col, description: $d}')" | jq .id)

# Grid Metabase lebar 24 kolom.
api PUT "/dashboard/$DASH_ID" "$(jq -n --argjson c "[$C1,$C2,$C3,$C4,$C5,$C6,$C7,$C8,$C9]" '{dashcards: [
  {id: -1, card_id: $c[0], row: 0,  col: 0,  size_x: 8,  size_y: 3},
  {id: -2, card_id: $c[1], row: 0,  col: 8,  size_x: 8,  size_y: 3},
  {id: -3, card_id: $c[2], row: 0,  col: 16, size_x: 8,  size_y: 3},
  {id: -4, card_id: $c[3], row: 3,  col: 0,  size_x: 14, size_y: 8},
  {id: -5, card_id: $c[4], row: 3,  col: 14, size_x: 10, size_y: 8},
  {id: -6, card_id: $c[5], row: 11, col: 0,  size_x: 12, size_y: 7},
  {id: -7, card_id: $c[6], row: 11, col: 12, size_x: 12, size_y: 7},
  {id: -8, card_id: $c[7], row: 18, col: 0,  size_x: 12, size_y: 7},
  {id: -9, card_id: $c[8], row: 18, col: 12, size_x: 12, size_y: 7}
]}')" >/dev/null

echo "Selesai: $MB_URL/dashboard/$DASH_ID"
