# Gizku Web — aturan kerja

## Release notes wajib di setiap merge ke `main` / deploy production

Merge ke `main` = deploy production (Vercel dan Coolify otomatis; setelah cutover hanya Coolify). Setiap merge ke `main` WAJIB, dalam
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

## Freeze merge ke `main` sampai cutover selesai

**Jangan merge apa pun ke `main`** (PR, merge lokal, push langsung, termasuk merge `develop` ke
`main`) sampai cutover production ke Biznet Gio + Coolify selesai dan dinyatakan stabil oleh Aji.
Jadwal cutover Kamis 2026-12-04 22:00 WIB; freeze paling cepat dicabut H+1 (2026-12-05) setelah
Aji mengonfirmasi. Merge ke `main` langsung men-deploy production di Vercel dan app uji di Coolify,
jadi perubahan baru di masa ini bisa mengganggu cutover dan rollback.

Selama freeze: kerja di branch fitur, merge ke `develop` (deploy ke staging.gizku.com) boleh.
Hotfix production hanya dengan izin eksplisit Aji di percakapan. Bagian ini dihapus setelah
freeze dicabut.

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

Database production tidak diakses dari laptop. `env-pull.sh production` sengaja tidak menulis
`DATABASE_URL`.
