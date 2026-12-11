# DAU & MAU per platform dan versi app (Metabase data.atmaji.id)

Metabase membaca DB **analytics** (`pg-analytics`, schema `mart`), bukan DB production. ETL harian
pukul 01:00 WIB menyalin data production ke `stage.*`, membangun `core.*`, lalu view `mart.*` dibaca
Metabase lewat role `metabase_ro`. ETL itu dikelola dari sesi infra di MacBook (`~/gizku-migrasi`),
bukan dari repo ini.

```
PROD gizku                    DB analytics                                   Metabase
user_app_clients ──ETL──► stage.app_clients ─┐
meals ──────────────ETL──► stage.meals ───────┼─► core.activity_client ──► mart.platform_* ──► dashboard
                                              │   (user, hari, platform,       mart.versi_terpasang
                                              │    versi) MENUMPUK
```

Perubahan ini hanya di DB analytics. DB production tidak berubah, jadi freeze migrasi SQL gizku
tidak berlaku.

## Definisi

| Istilah | Arti |
|---|---|
| Hari | Tanggal kalender WIB. Data sampai **kemarin** (ETL 01:00), jadi angka "hari ini" belum ada. |
| DAU | User unik aktif pada hari itu |
| MAU | User unik aktif dalam 30 hari yang berakhir kemarin (`mart.platform_versi_bulanan`: per bulan kalender) |
| Aktif | App mobile terlihat (header `X-App-*` / heartbeat, app 1.2.1+) **atau** mencatat makanan |
| Platform | `android`, `ios`, `telegram`, `web` |
| Versi | Versi app; `< 1.2.1` = app lama yang belum melapor versi (dari catatan makanan); `-` = Telegram/web |

Batasan:
- Riwayat per versi baru lengkap sejak `core.activity_client` mulai terisi. Isi awal hanya hari
  pertama dan terakhir terlihat per (user, versi), ditambah semua hari catat makanan.
- Hari user baru tertangkap kalau ETL 01:00 jalan sebelum user itu memakai app lagi esok harinya.
  Pemakaian antara 00:00 dan 01:00 bisa menimpa hari sebelumnya (efeknya kecil).
- Satu user yang update app di tengah periode terhitung di dua versi. Subtotal platform tetap unik.

## File

| File | Dijalankan | Isi |
|---|---|---|
| `analytics/10_schema.sql` | sekali, role pemilik schema | `stage.app_clients`, `core.activity_client` |
| `analytics/20_refresh.sql` | tiap ETL, setelah `stage.meals` terisi | ekstrak `user_app_clients` + isi absen harian (idempoten) |
| `analytics/30_mart.sql` | sekali (dan tiap view diubah) | 5 view mart + `grant select` ke `metabase_ro` |
| `scripts/metabase-dau-mau.sh` | sekali, setelah view ada | 9 question + dashboard di koleksi Gizku |

View mart:

| View | Kolom |
|---|---|
| `mart.platform_versi_ringkasan` | tanggal, platform, versi, dau, mau_30_hari, stickiness_pct (dengan subtotal `(semua)`) |
| `mart.platform_versi_harian` | tanggal, platform, versi, dau |
| `mart.platform_harian` | tanggal, platform, dau, mau_rolling_30 |
| `mart.platform_versi_bulanan` | bulan, platform, versi, mau |
| `mart.versi_terpasang` | platform, versi, user_aktif_30_hari, persen_platform |

## Pasang (sesi infra di MacBook)

1. Buka skrip/cron ETL analytics di server (yang menulis `core.refresh_log` tiap 01:00 WIB).
2. Jalankan `analytics/10_schema.sql` di DB analytics sebagai pemilik schema `stage`/`core`.
3. Di bagian ekstrak ETL, tambahkan pengisian `stage.app_clients` dari production
   (perintahnya ada di komentar atas `20_refresh.sql`; kolom `user_app_clients` itu tidak rahasia).
4. Tambahkan isi `analytics/20_refresh.sql` ke ETL **setelah** `stage.meals` diisi ulang.
5. Jalankan ETL sekali secara manual supaya `core.activity_client` langsung terisi.
6. Jalankan `analytics/30_mart.sql` sebagai pemilik schema `mart`.
7. Cek: `select * from mart.platform_versi_ringkasan` harus mengembalikan baris.
8. Buat dashboard:
   ```bash
   MB_URL=https://data.atmaji.id MB_API_KEY=<key> scripts/metabase-dau-mau.sh
   ```
   Skrip berhenti tanpa membuat apa pun kalau view belum ada.

## Diuji

Seluruh pipeline (10 → 20 → 30) dan semua query kartu dijalankan di DB staging gizku memakai tabel
dan view sementara (`pg_temp`, hilang di akhir transaksi), dengan data `user_app_clients` dan `meals`
staging.
