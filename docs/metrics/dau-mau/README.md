# DAU & MAU per platform dan versi app (Metabase data.atmaji.id)

## Definisi

| Istilah | Arti |
|---|---|
| Hari | Tanggal kalender WIB (`Asia/Jakarta`) |
| DAU | User unik yang aktif **hari ini** |
| MAU | User unik yang aktif dalam **30 hari terakhir** (termasuk hari ini) |
| Aktif | App mobile terlihat (header `X-App-*` / heartbeat, app 1.2.1+) **atau** mencatat makanan |
| Platform | `android`, `ios` (app), `telegram`, `web` |
| Versi | Versi app dari `user_app_clients`; `< 1.2.1` = app lama yang belum melapor versi; `-` = Telegram/web |

```
Sumber data saat ini (tanpa migrasi baru)

user_app_clients ── platform + versi + last_seen ──┐
                                                   ├─► 01 snapshot DAU/MAU per platform × versi
meals.source ───── platform + hari catat makanan ──┤   03 adopsi versi
                                                   └─► 02 tren harian per platform (hanya meals)
```

Batasan: `user_app_clients` hanya menyimpan *terakhir terlihat*, jadi angka per versi hanya bisa
dihitung untuk **hari ini / 30 hari terakhir**, bukan grafik ke belakang. Tren harian (02) memakai
catatan makanan, jadi buka app tanpa mencatat tidak terhitung dan versinya tidak diketahui.
Tren per versi butuh tabel absen harian baru (`sql/027`), yang menunggu freeze migrasi selesai.

## File

| File | Tampilan | Isi |
|---|---|---|
| `01_snapshot_platform_versi.sql` | tabel + 3 angka KPI | DAU, MAU, DAU/MAU % per platform × versi, subtotal platform, total unik |
| `02_tren_harian_platform.sql` | 2 grafik garis | DAU harian dan MAU rolling 30 hari per platform, 90 hari |
| `03_versi_terpasang.sql` | bar 100% | Versi terbaru tiap user aktif 30 hari (menjumlah 100% per platform) |

## Pasang otomatis (skrip)

1. Buat API key di Metabase: **Admin settings → Settings → Authentication → API keys → Create API key**.
   Isi nama (mis. `setup-dashboard`) dan grup **Administrators**, lalu salin key-nya (hanya tampil sekali).
2. Cek nama database Gizku di **Admin settings → Databases** (default skrip: `Gizku Production`).
3. Dari root repo gizku-web:
   ```bash
   MB_URL=https://data.atmaji.id MB_API_KEY=<key> scripts/metabase-dau-mau.sh "Gizku Production"
   ```
4. Buka URL dashboard yang dicetak di akhir.
5. Setelah selesai, hapus/nonaktifkan API key itu bila tidak dipakai lagi.

## Pasang manual (UI Metabase)

Ulangi untuk tiap query:

1. **+ New → SQL query**, pilih database Gizku.
2. Tempel isi file `.sql`, klik ▶ (Run).
3. Klik **Visualization**:
   - 01 → **Table**.
   - 02 → **Line**; X-axis `tanggal`, series breakout `platform`, Y-axis `dau`. Simpan, lalu
     duplikat dan ganti Y-axis ke `mau_rolling_30`.
   - 03 → **Bar**; X-axis `platform`, breakout `versi`, Y-axis `user_aktif_30_hari`,
     Display → **Stack – 100%**.
4. **Save** ke koleksi `Gizku — DAU & MAU`.
5. KPI: buat SQL baru `select dau from ( <isi 01> ) t where platform = '(semua)' and versi = '(semua)'`,
   visualisasi **Number**. Ulangi untuk `mau` dan `"dau/mau %"`.
6. **+ New → Dashboard** `Gizku — DAU & MAU`, tambahkan semua question: 3 KPI di baris atas, tabel
   01 + bar 03 di tengah, dua grafik tren di bawah.

## Hak akses database

User database yang dipakai Metabase harus bisa `select` dari `user_app_clients` dan `meals`.
Kalau Metabase memakai role baca-saja `sqlgw_ro` (atau role sejenis) dan muncul
`permission denied`, beri hak dengan permintaan tulis: `grant select on public.user_app_clients to <role>`.
