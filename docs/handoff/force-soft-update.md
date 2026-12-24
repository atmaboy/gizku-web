# Handoff: force update & soft update

Tanggal: 24 Des 2026
Untuk: sesi Claude Code dengan akses `atmaboy/gizku-web` dan `atmaboy/gizku-mobile`
Desain: https://claude.ai/artifact/41GEjWQoe6pzvMHRN7obXh (halaman Aplikasi: F1–F3, S1–S3; halaman Backoffice: B1–B9)
File desain: `project/Admin.dc.html` (backoffice), `project/Main.dc.html` (force), `project/Soft.dc.html` (soft). Board lain memakai tiga file itu dengan state berbeda.
Kode yang dicek: `gizku-web` `main` @ `c339d1d` (versi 1.28.5), `gizku-mobile` `main` @ `6843d59` (versi 1.5.0). Isi `develop` sama dengan `main` di kedua repo.
Status: siap dikerjakan. Belum ada kode yang diubah.

Angka, versi 1.5.1 ke atas, dan nama user di canvas adalah contoh. Kalau canvas dan dokumen ini berbeda, ikuti canvas untuk tampilan dan dokumen ini untuk logika.

## Cara kerja

1. Buat branch dari `develop` di tiap repo, misalnya `feat/app-update`. PR ke `develop` dulu (staging), baru ke `main` setelah disetujui Aji.
2. Kerjakan A1 sampai A7 berurutan, lalu berhenti supaya Aji cek di staging. Setelah oke, lanjut B1 sampai B5.
3. Pakai token warna dan huruf yang ada di repo, jangan menulis kode warna langsung.

## Alur

```
App dibuka / login / kembali ke depan
        │  GET /api/app-update  (header X-App-Platform, X-App-Version, token kalau ada)
        ▼
Server mencocokkan versi + user dengan pengaturan platform itu
        ├─ kena force  → layar penuh /update, tidak bisa ditutup
        ├─ kena soft   → sheet di Riwayat, bisa "Nanti"
        └─ tidak kena  → jalan biasa
```

## Keputusan final (Aji, 24 Des 2026)

| # | Keputusan |
|---|---|
| K1 | Force = satu layar penuh. Soft = sheet, hanya di Riwayat. |
| K2 | Masuk rilis mobile **1.5.0**. App sebelum 1.5.0 dibiarkan, tidak ada penanganan khusus. |
| K3 | Android dan iOS diatur terpisah: jenis update, versi, teks, daftar user. |
| K4 | Tiap platform hanya punya satu jenis update aktif: Mati, Force, atau Soft. Tidak bisa keduanya. Targetnya semua user atau user tertentu, satu daftar per platform, maksimal 200 user. |
| K5 | Soft muncul lagi setelah ditunda: default 3 hari, bisa diatur 1–30. |
| K6 | Teks hanya judul dan deskripsi singkat, ID dan EN, diatur di backoffice. Tidak ada poin-poin. |
| K7 | Backoffice tidak menampilkan jumlah perangkat per versi (sudah ada di datamart). |
| K8 | Daftar versi diambil otomatis dari `RELEASES.mobile` di `lib/releaseNotes.ts`. Tidak ada tabel versi di DB. |
| K9 | Versi "Terbaru" tetap dipilih admin, dan harus mencentang "Rollout 100%" sebelum bisa simpan. |
| K10 | Menu baru "Update Aplikasi" di grup Sistem. |

## Default yang dipakai

Aji belum menjawab tiga hal ini secara khusus. Pakai default berikut kecuali Aji bilang lain.

- U1. Kalau cek versi gagal (offline, timeout, server galat), app tetap terbuka. Sama dengan cek maintenance sekarang.
- U2. Pemblokiran hanya di layar app. API tidak menolak request dari versi lama.
- U3. Kalau versi "Terbaru" berganti saat soft masih ditunda, sheet boleh muncul lagi untuk versi baru itu.

---

## A. gizku-web

- [x] **A1. Status rilis per platform di `lib/releaseNotes.ts`**
  - Sekarang `status` hanya satu untuk Android dan iOS. Tambah field opsional di `Release`:
    ```ts
    /** Khusus mobile: tanggal versi ini tayang di tiap store. Tidak ada = belum tayang di sana. */
    stores?: { android?: string; ios?: string }
    ```
  - `status` tetap ada: `'released'` begitu tayang di minimal satu store.
  - Isi `1.4.0` dengan `stores: { android: '2026-12-17' }`. Entry `1.5.0` belum diberi `stores` sampai benar-benar tayang.
  - Tambah `UPDATE_MIN_VERSION = '1.5.0'` dan helper `storeVersions(platform: 'android' | 'ios'): string[]`: versi mobile ≥ 1.5.0 yang punya tanggal di platform itu, urut lama ke baru.
  - Tambah test di `lib/releaseNotes.test.ts`: entry mobile ≥ 1.5.0 berstatus `released` wajib punya minimal satu `stores`; yang `unreleased` tidak boleh punya; tanggalnya ISO.
  - `/admin/releases`: badge mobile menampilkan store mana yang sudah tayang.

- [x] **A2. Aturan murni di `lib/appUpdate.ts` + test** (tanpa db, pola `lib/premiumSale.ts`)
  - Bentuk config, disimpan di `admin_config` dengan key `app_update_config` (tidak perlu migrasi untuk ini):
    ```ts
    type Copy = { title: string; body: string }
    type Texts = { id: Copy; en: Copy }
    type PlatformUpdate = {
      latest: string | null          // versi "Terbaru"
      rollout: boolean
      storeUrl: string
      mode: 'off' | 'force' | 'soft' // satu pilihan, bukan dua switch
      upTo: string | null            // versi terakhir yang kena, inklusif
      audience: 'all' | 'some'
      userIds: string[]              // maks 200
      repeatDays: number             // hanya dipakai soft, 1–30, default 3
      copy: { force: Texts; soft: Texts }   // teks tiap jenis tetap tersimpan saat ganti pilihan
    }
    type AppUpdateConfig = Record<'android' | 'ios', PlatformUpdate>
    ```
  - `decideUpdate(config, client, userId | null)`:
    1. Tidak ada `client`, `mode = 'off'`, `latest` kosong, atau versi app ≥ `latest` → tidak ada update.
    2. Kena kalau versi ≤ `upTo` dan (`audience = 'all'` atau `userId` ada di daftar).
    3. Yang dikirim ke app sesuai `mode`: force atau soft.
  - Bandingkan versi sebagai angka per bagian, bukan string (`1.10.0` > `1.9.0`). Akhiran seperti `-beta` diabaikan.
  - `validateAppUpdate`:
    - `latest` harus ada di `storeVersions(platform)` dan `rollout` harus `true`.
    - `upTo` harus ada di daftar versi dan lebih kecil dari `latest`.
    - `audience = 'some'` wajib berisi 1–200 user.
    - Judul 1–40 karakter dan deskripsi 1–80 karakter, ID dan EN, untuk jenis yang dipilih.
    - `storeUrl` harus https dengan host `play.google.com` (Android) atau `apps.apple.com` (iOS).
  - Teks bawaan:

    | | Judul | Deskripsi |
    |---|---|---|
    | Force ID | Update Gizku dulu, ya | Biar bisa lanjut catat makan. |
    | Force EN | Update Gizku to continue | Then log your meals as usual. |
    | Soft ID | Gizku {versi} sudah ada | Ada perbaikan di versi ini. |
    | Soft EN | Gizku {versi} is here | A few fixes in this version. |

    `{versi}` diganti nilai `latest` di server. Kalau config rusak atau gagal dibaca, pakai default dengan `mode = 'off'`.

- [x] **A3. Migrasi `sql/031_app_update_log.sql`**
  - Hanya untuk riwayat perubahan. Idempoten, ikuti gaya `sql/030`:
    ```sql
    CREATE TABLE IF NOT EXISTS app_update_log (
      id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      platform   TEXT NOT NULL,           -- 'android' | 'ios'
      changes    JSONB NOT NULL,          -- [{ "field": "update", "from": "...", "to": "..." }]
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_app_update_log_created ON app_update_log (created_at DESC);
    ```
  - Tambah tabelnya di `drizzle/schema.ts`, dan `GRANT SELECT` ke `sqlgw_ro` dengan pola `DO $$ … $$` di `sql/030`.
  - Tidak ada kolom admin, karena backoffice memakai satu login bersama.
  - Kalau daftar user berubah, simpan jumlahnya saja di log, jangan isi daftarnya.

- [x] **A4. API publik `GET /api/app-update`**
  - Baca platform dan versi lewat `parseAppClient(req.headers)`. Token opsional: ada dan valid → pakai `userId`; tidak ada atau tidak valid → anggap belum login, **jangan** balas 401 (401 membuat app logout).
  - Respons:
    ```json
    { "update": null }
    { "update": { "kind": "force", "latest": "1.6.0", "storeUrl": "https://…",
                  "copy": { "id": { "title": "…", "body": "…" }, "en": { "title": "…", "body": "…" } } } }
    ```
    Untuk `"kind": "soft"` tambah `"repeatDays": 3`.
  - Jangan pernah mengirim isi daftar user ke app.
  - Galat apa pun → `{ "update": null }`. Config boleh di-cache di memori ±10 detik (pola `lib/maintenance.ts`), respons `no-store`.
  - Jangan dimasukkan ke `EXEMPT_PREFIXES` di `lib/maintenanceGate.ts`: maintenance menang atas update.

- [x] **A5. API backoffice `/api/admin/app-update`** (pola `app/api/admin/goals/route.ts`)
  - `GET` overview: config, `storeVersions` tiap platform, username untuk setiap `userIds`, 20 riwayat terakhir. User yang sudah dihapus tidak ditampilkan dan hilang dari daftar saat disimpan berikutnya.
  - `POST ?action=resolve_users`: terima daftar username atau email campuran, cocokkan tanpa membedakan huruf besar kecil, balas `found` (id + username) dan `notFound`. Batasi 500 baris per request.
  - `POST ?action=save`: `{ platform, config, adminPassword }`. Pakai `assertAdminPassword`, lalu `validateAppUpdate`, simpan **hanya platform itu**, tulis `app_update_log`, dan kosongkan cache.
  - Batas 200 user dicek di server juga.

- [x] **A6. Halaman `/admin/app-update`**
  - Menu "Update Aplikasi" di `components/admin/shell/nav.ts`, grup Sistem, setelah Rilis & Fitur, ikon `Smartphone`.
  - Pakai komponen di `components/admin/ui`. Peta desain:

    | Board | State |
    |---|---|
    | B1 | Android, force, semua user |
    | B2 | Konfirmasi simpan |
    | B3 | iOS, soft, riwayat terbuka |
    | B7 | User tertentu |
    | B8 | Daftar penuh 200/200 |
    | B6 | HP |
    | B9 | iOS belum rilis |
    | B4 / B5 | Memuat / gagal memuat |

  - **Susunan**: satu kolom dari atas ke bawah (lebar maks. 800px), di bawah tab Android / iOS. Tiap baris: label di kiri, isian di kanan; di HP label pindah ke atas isian.
    1. Versi di store: Terbaru, Rollout, Tautan.
    2. Jenis update: radio Mati, Force update, atau Soft update.
    3. Yang kena: Versi, User, dan Muncul lagi (hanya soft).
    4. Tampilan di app: Bahasa, Judul, Deskripsi, Pratinjau.
    - Pilih Mati → langkah 3 dan 4 hilang. Riwayat ada di bawah kartu.
    - Ganti Force ↔ Soft → versi dan daftar user tetap; teks dan pratinjau ikut jenisnya.
  - **Versi**: dropdown berisi `storeVersions` di bawah `latest`. Di bawahnya ada satu kalimat dampak, misalnya "1.5.1 ke bawah tidak bisa pakai app" (force) atau "1.5.1 ke bawah diajak update, bisa ditunda" (soft). Tidak ada ikon gembok di halaman ini, kecuali di dalam pratinjau app.
  - **Terbaru**: ganti versi → centang "Rollout 100%" lepas lagi, dan `upTo` diturunkan kalau melewati batas baru.
  - **Daftar user**: tombol "6/200" di samping Semua / Tertentu untuk buka-tutup. Terbuka otomatis kalau daftar kosong, setelah menambah user, atau ada yang tidak ditemukan. Input hilang saat 200/200. Kalau yang ditempel melebihi sisa kuota, sisanya ditampilkan sebagai "n tidak muat".
  - **Tab Android / iOS**: menampilkan status tersingkat, misalnya "Force ≤1.5.1", "Soft ≤1.5.1 · 6" (6 user), atau "Mati". Titik kuning = ada perubahan yang belum disimpan di platform itu.
  - **Pratinjau**: ada di akhir langkah 4, mengikuti jenis dan bahasa yang dipilih, dan berubah langsung saat Judul atau Deskripsi diketik. Default hanya bagian pentingnya; "Lihat satu layar" menampilkan layar penuh.
  - **Bar simpan** hanya muncul kalau ada perubahan. Kalau belum bisa disimpan, bar menampilkan alasannya: "Rollout belum 100%", "Daftar user kosong", atau "Teks ID / EN kosong".
  - **Konfirmasi**: perluas `ConfirmPasswordModal` supaya bisa menampilkan daftar perubahan. Kalimat "Semua user di ≤1.5.1 terkunci sampai update." wajib ada saat force diaktifkan atau diubah.
  - Semua tombol ikon punya `aria-label`; teksnya sudah ada di file desain.
  - **State yang belum digambar:** saat 1.5.0 baru tayang, hanya ada satu versi. Langkah 1 tetap tampil, dan di langkah 2 hanya Mati yang bisa dipilih, sampai versi berikutnya tayang.
  - B9 (iOS belum rilis) tampil selama `storeVersions('ios')` kosong. Apple ID yang diisi disimpan sebagai `https://apps.apple.com/app/id{angka}`.

- [x] **A7. Release notes dan aturan repo**
  - Entry baru `RELEASES.web` **1.29.0** (minor), sebut "jalankan sql/031 sebelum deploy". Naikkan `package.json` dan `package-lock.json`, perbarui `FEATURES.web`.
  - Perbarui `CLAUDE.md` di **kedua** repo: setelah versi tayang di store, isi `stores.android` atau `stores.ios` dengan tanggalnya, bukan hanya mengubah `status`.
  - `npm test` lulus.

## B. gizku-mobile

- [x] **B0. Pastikan 1.5.0 belum dikirim ke store**
  - Dikonfirmasi Aji 24 Des 2026: belum dikirim. 1.5.0 sengaja menunggu fitur ini dan dirilis bersamaan.
  - Jangan submit build 1.5.0 ke Play Store atau App Store sebelum B1 sampai B5 selesai dan lolos C2.

- [ ] **B1. API dan state**
  - `src/api/appUpdate.ts` memanggil `GET /api/app-update` dengan token kalau ada, `silentUnauthorized: true`, dan timeout pendek (±4 detik) supaya layar pembuka tidak tertahan lama.
  - Cek dijalankan: saat app dibuka (setelah cek maintenance dan sesi dimuat), setelah login atau daftar, dan saat app kembali ke depan (maks. sekali per 10 menit). Di layar force, cek ulang **setiap kali** app kembali ke depan, supaya user lepas begitu admin mematikan force.
  - Backend lama membalas 404 → anggap tidak ada update.
  - **Jangan logout.** Alur maintenance memanggil `logout()`; alur ini tidak boleh.
  - Force yang datang saat analisa foto berjalan ditahan sampai `CaptureAnalysisModal` ditutup.

- [ ] **B2. Layar force `app/update.tsx`** (F1–F3)
  - Watcher di `app/_layout.tsx` dan redirect di `app/index.tsx`, pola `MaintenanceWatcher`. Urutan: maintenance → force update → login / ganti password / Riwayat. Daftarkan route di `Stack`, dengan gesture kembali dimatikan.
  - Tombol kembali Android keluar dari app, tidak kembali ke layar sebelumnya. Notifikasi yang disentuh juga tidak boleh melewati layar ini.
  - Ukuran, dari atas ke bawah:
    - Latar `colors.green[50]`. Padding 24 kiri kanan, ditambah safe area atas dan bawah.
    - Di tengah layar: `GizkuAppIcon` 112 tanpa bayangan, dengan badge 44 di pojok kanan bawah (keluar 10, garis tepi 3 sewarna latar).
    - Judul 28/34 semibold, jarak 36 dari logo. Deskripsi 16/24, jarak 8, lebar maks. 310.
    - Baris versi 16 semibold, jarak 24: versi terpasang, panah, versi terbaru (hijau).
    - Menempel di bawah: tombol Update tinggi 52 radius 14 selebar layar, lalu tautan "Bantuan" tinggi 44.
  - State logo:

    | State | Logo | Tombol |
    |---|---|---|
    | Terkunci | badge gembok (`IconLock`) | Update |
    | Membuka store | cincin G berputar | Membuka… |
    | Gagal | badge merah (`IconAlertCircle`), deskripsi jadi "Play Store gagal dibuka." | Coba lagi |

  - `GizkuMarkGlyph` perlu dipisah supaya hanya cincin yang berputar. Berhenti kalau "Kurangi gerakan" aktif (`src/utils/useReduceMotion.ts`).
  - Android: coba `market://details?id=com.gizku.app`, kalau gagal buka `storeUrl`. iOS: langsung `storeUrl`.
  - "Bantuan" membuka dialog kecil berisi email saja, tanpa Telegram:
    - ID: "Kalau butuh bantuan, hubungi" lalu **support@gizku.com** di baris berikutnya. Tombol "Tutup".
    - EN: "If you need help, contact" lalu **support@gizku.com**. Tombol "Close".
    - Buat key teks baru. Jangan pakai `maintenance.needHelpDesc`, karena isinya masih menyebut Telegram dan dipakai layar maintenance.

- [ ] **B3. Sheet soft di Riwayat** (S1–S3)
  - Tampil hanya saat tab Riwayat sedang dibuka. `BottomSheet` di `src/components/stats/primitives.tsx` selalu punya baris judul dan tombol X; tambah prop untuk menyembunyikannya, jangan buat komponen sheet baru.
  - Isi satu baris: `GizkuAppIcon` 56 dengan badge muat ulang hijau 26 (`IconRefresh`), di kanannya judul 17/24 semibold dan deskripsi 14/20. Jarak 24 ke baris tombol.
  - Tombol tinggi 52 radius 14, jarak 10: "Nanti" (garis tepi) dan "Update" (hijau) dengan lebar 1 banding 2.
  - Saat "Update" ditekan, badge hilang, cincin G berputar, dan tombol jadi "Membuka…", sama seperti layar force.
  - "Nanti", ketuk area gelap, dan tombol kembali Android = ditunda. Simpan `{ version, at }` di SecureStore (`src/utils/storage.ts`), muncul lagi setelah `repeatDays` hari. Tombol "Update" juga dihitung menunda, supaya sheet tidak langsung muncul lagi saat user kembali.
  - Satu sheet dalam satu waktu: kalau `PremiumOverlays` atau permintaan ulasan sedang tampil, soft update menunggu.

- [ ] **B4. Teks dan aksesibilitas**
  - Judul dan deskripsi dari server sesuai bahasa app. Teks tombol di `src/i18n/translations.ts`, ID dan EN: Update, Membuka…, Coba lagi, Nanti, Bantuan, Tutup, "{store} gagal dibuka."
  - `1.5.1 → 1.7.0` dibaca pembaca layar sebagai "Versi kamu 1.5.1, terbaru 1.7.0". Judul dan deskripsi tidak boleh terpotong saat ukuran huruf HP dibesarkan.

- [ ] **B5. Release notes mobile**
  - Versi **tidak** dinaikkan: tambahkan ke entry `1.5.0` yang masih `unreleased`.
  - `feat`: "Gizku memberi tahu saat ada versi baru. Untuk versi yang sudah tidak bisa dipakai, app meminta update dulu (butuh backend web ≥ 1.29.0)."
  - Perbarui `FEATURES.mobile` (`unreleasedIn: '1.5.0'`) dan README.
  - `npm run typecheck` dan `npm run lint` lulus.

## C. Uji dan rilis

- [ ] **C1. Test otomatis (web)**
  - `1.10.0` dibanding `1.9.0`; versi sama dengan `latest`; versi lebih baru dari `latest`.
  - `mode` off, force, dan soft masing-masing menghasilkan respons yang benar. User di luar daftar tidak kena apa pun.
  - Belum login + `audience = 'some'` → tidak kena. Token kedaluwarsa → 200, bukan 401.
  - Simpan Android tidak mengubah iOS. User ke-201 ditolak. Rollout belum dicentang ditolak.

- [ ] **C2. Uji di staging**
  - Build staging versinya sama dengan rilis, jadi untuk mencoba force butuh `latest` yang lebih tinggi dari versi app. Buat build staging lokal dengan versi lebih rendah, atau isi `stores` contoh **hanya di branch uji**. Jangan merge data contoh ke `main`.
  - Coba: force semua user, force satu user, soft lalu "Nanti", mode pesawat, maintenance dan force aktif bersamaan, matikan force saat user masih di layar terkunci.

- [ ] **C3. Urutan rilis**
  1. Jalankan `sql/031` di staging, lalu production.
  2. Deploy web 1.29.0. App lama tidak terpengaruh karena tidak memanggil endpoint ini.
  3. Rilis mobile 1.5.0.
  4. Setelah tayang, isi `stores.android` / `stores.ios` dan `status` di `releaseNotes.ts`, merge ke `main`.
  5. Force dan soft baru bisa dipakai saat versi **sesudah** 1.5.0 tayang.

## Di luar lingkup

Push notification untuk ajakan update, jadwal aktif otomatis, menolak request API dari versi lama, dan grafik versi di backoffice.

## Prompt pembuka untuk sesi baru

```
Kerjakan fitur force update & soft update Gizku.

1. Baca handoff/force-soft-update.md di project Gizku, lalu CLAUDE.md di repo gizku-web dan gizku-mobile.
2. Buka desainnya di link pada dokumen itu. Ikuti canvas untuk tampilan dan dokumen untuk logika.
3. Buat branch feat/app-update dari develop di gizku-web. Kerjakan A1 sampai A7 berurutan, dan centang tiap langkah di dokumen setelah selesai dan lulus test.
4. Berhenti setelah A7. Buka PR ke develop, kasih ringkasan singkat dan cara aku cek di staging.
5. Bagian B baru dikerjakan setelah aku bilang lanjut. Fitur ini masuk versi 1.5.0 yang belum dikirim ke store, jadi versi app tidak dinaikkan.

Jangan merge ke main dan jangan jalankan SQL di production tanpa persetujuanku.
```
