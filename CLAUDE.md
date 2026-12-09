# Gizku Web — aturan kerja

## Release notes wajib di setiap merge ke `main` / deploy production

Merge ke `main` = deploy production (Coolify otomatis). Setiap merge ke `main` WAJIB, dalam
perubahan yang sama (PR / commit yang sama):

1. **Tambah entry baru** di `RELEASES.web` pada `lib/releaseNotes.ts` (terbaru di paling atas):
   `version`, `date` (YYYY-MM-DD), dan `changes` bertipe `feat` | `fix` | `improve` | `chore`.
   Tulis dari sisi dampak ke user/admin, bukan nama file.
2. **Naikkan versi web** di `package.json` (dan 2 baris versi teratas di `package-lock.json`) supaya
   sama persis dengan entry teratas. Aturan semver:
   - `patch` (1.7.3 → 1.7.4): bug fix, perbaikan kecil, tweak copy/UI.
   - `minor` (1.7.3 → 1.8.0): fitur baru atau perubahan perilaku yang kompatibel.
   - `major` (1.7.3 → 2.0.0): breaking change (API tidak kompatibel, migrasi besar).
3. **Perbarui `FEATURES.web`** bila ada fitur yang ditambah, berubah, atau dihapus.
4. Bila perubahan API memengaruhi app mobile (field/param baru, perubahan kontrak), tulis juga
   syaratnya di entry mobile terkait (mis. "butuh backend web ≥ 1.7.3").
5. Jalankan `npm test` — `lib/releaseNotes.test.ts` memeriksa format, urutan versi, dan kesamaan
   versi dengan `package.json`.
6. Perubahan DB yang butuh migrasi SQL manual (`sql/NNN_*.sql`) disebut di entry release notes
   ("jalankan sql/NNN sebelum deploy").

## Freeze migrasi SQL selama pindah ke Biznet Gio + Coolify

**Tidak boleh ada migrasi SQL baru** (`sql/NNN_*.sql`) mulai Tahap 2 migrasi (salin database ke
server baru) sampai H+14 setelah cutover (akhir jendela rollback). Database lama dan baru harus
tetap punya schema yang sama supaya rollback ke Supabase/Vercel aman. Perubahan yang butuh
migrasi SQL ditunda sampai freeze berakhir.

Release notes **mobile** juga dikelola di file yang sama (`RELEASES.mobile`, `FEATURES.mobile`) dan
tampil di backoffice `/admin/releases`. Aturan lengkap sisi mobile ada di `CLAUDE.md` repo gizku-mobile.

Perubahan yang tidak perlu entry: typo di komentar, refactor tanpa efek perilaku, perubahan
dokumentasi/test saja. Kalau ragu, tambahkan entry `chore`.

## Environment lokal dan database staging

Staging jalan di Coolify (server staging, branch `develop`, https://staging.gizku.com), bukan
Vercel lagi. Jangan pakai `vercel env pull`. Untuk mengisi `.env.local` dan akses database staging:

1. Sekali per laptop: tambah host `gizku-staging-db` di `~/.ssh/config` (user `dbtunnel`, key
   khusus tunnel, `LocalForward 15433 127.0.0.1:15432`). User itu tidak punya shell dan hanya
   boleh membuka tunnel ke database staging.
2. `scripts/db-tunnel.sh` membuka tunnel ke database staging di `127.0.0.1:15433`
   (`scripts/db-tunnel.sh stop` untuk menutup).
3. `COOLIFY_URL=https://coolify.atmaji.id COOLIFY_TOKEN=<token> scripts/env-pull.sh staging`
   menulis `.env.local` dari env app staging di Coolify. `DATABASE_URL` otomatis diarahkan ke
   tunnel. `.env.local` lama disimpan sebagai `.env.backup.local`. Token Coolify (izin read +
   read:sensitive) disimpan di shell atau password manager, jangan di repo.

Database production tidak diakses langsung dari laptop (pakai SQL gateway di bawah). `env-pull.sh production` sengaja tidak menulis
`DATABASE_URL`.

## SQL gateway: jalankan SQL di staging dan production lewat HTTPS

Untuk sesi tanpa tunnel (sesi cloud, atau laptop selain MacBook Aji) pakai `scripts/sqlgw.mjs`.
Skrip ini memanggil SQL gateway (repo privat `atmaboy/sql-gateway`); aturan aksesnya ditegakkan di
server, bukan di skrip.

```bash
node scripts/sqlgw.mjs staging "select count(*) from users"
node scripts/sqlgw.mjs prod "select id, username, created_at from users order by created_at desc limit 5"
node scripts/sqlgw.mjs staging --write --file sql/028_contoh.sql
node scripts/sqlgw.mjs prod --write --note "alasan singkat untuk Aji" "update ... where ..."
node scripts/sqlgw.mjs prod --status <id>     # ambil hasil permintaan yang tadi menunggu izin
node scripts/sqlgw.mjs prod --targets         # cek koneksi dan hak token
```

| | Baca | Tulis (`--write`) |
|---|---|---|
| `staging` | bebas | bebas |
| `prod` | bebas, lewat role baca-saja | menunggu tombol **Setujui** dari Aji di Telegram (10 menit) |

Aturan pakai:

- **Production baca-saja tidak melihat kolom rahasia**: `users.password_hash`, `admin_config.value`,
  `kv_store.value`, `nutrilog_kv.value`, `email_verification_tokens.token_hash`, `push_tokens.token`,
  `telegram_link_tokens.token`, `limit_requests.sender_account_number`. `select *` pada tabel itu
  ditolak (`permission denied`), jadi sebut kolomnya satu per satu. Jangan mencoba mengakalinya.
- **Tabel baru tidak otomatis terbaca di production.** Setelah migrasi yang membuat tabel, minta hak
  bacanya lewat permintaan tulis: `grant select on public.nama_tabel to sqlgw_ro` (kecuali kolom
  rahasia: beri `grant select (kolom, ...)` saja).
- **Tulis ke production**: sebelum mengirim, hitung dulu dampaknya di mode baca
  (`select count(*) ... where ...`) dan tulis hasilnya di `--note`. Pesan izin hanya menampilkan
  SQL dan catatan itu; tidak ada uji coba otomatis. Semua pernyataan dalam satu permintaan jalan
  dalam satu transaksi: gagal satu, batal semua. Jangan menulis `BEGIN` / `COMMIT` sendiri.
- Kalau Aji menekan Tolak atau tidak menjawab 10 menit, jangan kirim ulang berkali-kali. Tanya dulu.
- Freeze migrasi SQL di atas tetap berlaku: gateway bukan jalan pintas untuk melewatinya.
- Jangan pernah mencetak atau menyalin token gateway ke output, commit, atau log.

Env yang dibaca skrip: `SQLGW_STG_HOST`, `SQLGW_PROD_HOST` (alamat gateway) dan, kalau ada,
`SQLGW_STG_TOKEN`, `SQLGW_PROD_TOKEN`. Di MacBook Aji nilainya ada di `~/gizku-migrasi/secrets.env`.
Di sesi cloud, alamat diisi di *Environment variables* dan kedua domain gateway dimasukkan ke
*Allowed domains*; token sebaiknya dipasang sebagai *Network secret* (tipe Bearer) untuk domain
itu, supaya token tidak pernah masuk ke dalam sesi.
