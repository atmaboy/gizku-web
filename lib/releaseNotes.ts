/**
 * Sumber tunggal daftar fitur & release notes Gizku (web + mobile), ditampilkan di
 * backoffice: /admin/releases.
 *
 * ATURAN (lihat CLAUDE.md): setiap merge ke `main` / deploy production WAJIB
 *   1. menambah entry baru di `releases` platform yang berubah (terbaru di paling atas),
 *   2. menaikkan versi (semver) — web: `package.json`, mobile: `app.config.ts` + `package.json`
 *      di repo gizku-mobile — supaya sama dengan entry teratas,
 *   3. memperbarui `features` bila ada fitur baru / berubah / dihapus.
 * `lib/releaseNotes.test.ts` memeriksa konsistensinya.
 */

import { compareSemver } from './version'

export type Platform = 'web' | 'mobile'
export type ChangeType = 'feat' | 'fix' | 'improve' | 'chore'

export type ReleaseChange = { type: ChangeType; text: string }

export type Release = {
  /** Semver tanpa prefix "v", mis. "1.7.3". */
  version: string
  /** Tanggal ISO (YYYY-MM-DD). */
  date: string
  /**
   * 'unreleased' = sudah di `main` tapi belum dirilis ke store (khusus mobile; web otomatis
   * rilis saat merge ke main karena Vercel deploy production).
   */
  status?: 'released' | 'unreleased'
  /** Khusus mobile: tanggal versi ini tayang di tiap store. Tidak ada = belum tayang di sana. */
  stores?: { android?: string; ios?: string }
  note?: string
  changes: ReleaseChange[]
}

export type FeatureItem = {
  name: string
  description: string
  /**
   * Versi rilis (yang berstatus 'unreleased' di RELEASES platform yang sama) tempat fitur ini baru akan tersedia.
   * Hapus penanda ini saat rilisnya berubah jadi 'released' — `releaseNotes.test.ts` memeriksanya.
   */
  unreleasedIn?: string
  /** Fitur khusus satu store: `unreleasedIn` boleh tetap ada sampai versi itu tayang di store tersebut. */
  onlyOn?: StorePlatform
}

export type FeatureGroup = { group: string; items: FeatureItem[] }

export type StorePlatform = 'android' | 'ios'

/** Versi mobile pertama yang bisa diberi force / soft update (lihat lib/appUpdate.ts). */
export const UPDATE_MIN_VERSION = '1.5.0'

export const PLATFORM_LABEL: Record<Platform, string> = { web: 'Web', mobile: 'Mobile App' }

export const FEATURES: Record<Platform, FeatureGroup[]> = {
  web: [
    {
      group: 'Pengguna',
      items: [
        { name: 'Foto ulang', description: 'Foto yang ditandai bisa diulang; hasil baru menimpa yang lama dan kuota tetap terpotong.' },
        { name: 'Progres & target harian (API)', description: 'API progres harian (6 hari), mingguan (4 minggu Senin–Minggu), dan bulanan (12 bulan tahun berjalan) dengan batas hari WIB dan meal terhapus diabaikan, target kalori & makro per user, rata-rata kalori terbakar dari gender + umur (AKG Kemenkes 2019), dan profil gender/tanggal lahir. Hari sebelumnya, mingguan, bulanan, dan target makro bisa dikunci untuk Premium; user gratis mendapat 403 premium_required.' },
        { name: 'Analisa foto makanan', description: 'Upload/kamera, AI (Anthropic Claude) mendeteksi makanan beserta kalori, protein, karbo, dan lemak. Kuota harian terpotong jika analisa berhasil; foto bukan makanan gratis maksimal 5 kali sehari. AI juga mencatat sumber gambar (foto langsung, screenshot, foto dari layar, atau gambar cetak) untuk pemantauan admin; belum ada yang diblokir.' },
        { name: 'Tab Progres (info)', description: 'Tab Progres di nav web membuka /main/progres: isi Progres (Gratis/Premium) dan cara membukanya di aplikasi. Premium tidak dijual di web.' },
        { name: 'Riwayat & statistik', description: 'Rekap harian/mingguan, ringkasan nutrisi per hari, edit hasil analisa. Filter per tanggal atau jendela N hari terakhir.' },
        { name: 'Autentikasi', description: 'Login/register JWT custom; wajib setuju Syarat & Ketentuan + Kebijakan Privasi saat register; email palsu/sementara (example.com, mailinator, dll.) ditolak saat daftar & ganti email.' },
        { name: 'Reset & ubah password, ubah email', description: 'Lupa password lewat tautan email dari halaman login atau layar Ubah Password; ubah password dan email dari Settings; admin bisa reset password user (user dipaksa ganti password di login berikutnya).' },
        { name: 'Verifikasi 2 langkah admin', description: 'Opsional, dinyalakan di Pengaturan: login backoffice meminta kode dari Telegram atau kode cadangan.' },
        { name: 'Dwibahasa (Indonesia/English)', description: 'UI, hasil analisa AI, dan konten legal dalam dua bahasa.' },
        { name: 'Request Kenaikan Limit Analisa', description: 'Ajukan tambahan kuota harian via transfer bank manual (tier, kode unik, bukti transfer) + ledger penggunaan.' },
        { name: 'Integrasi Telegram Bot', description: 'Hubungkan akun via OTP 6 digit, kirim foto ke bot untuk dianalisa dan tercatat ke riwayat.' },
        { name: 'Halaman legal publik', description: '/legal/[slug] — Syarat & Ketentuan, Kebijakan Privasi, dokumen custom, dwibahasa.' },
        { name: 'Landing page', description: 'Landing publik dua bahasa (Indonesia di /, English di /en) dengan piring interaktif, diatur dari builder, dengan SEO.' },
        { name: 'Maintenance mode aware', description: 'Saat mode pemeliharaan aktif, semua API user dijawab 503 (kecuali backoffice, cron, webhook, webhook bot Telegram, konten publik; bot membalas pesan maintenance); user web/mobile otomatis logout & diarahkan ke halaman maintenance.' },
      ],
    },
    {
      group: 'Backoffice',
      items: [
        { name: 'Cari user', description: 'Cari berdasarkan username atau email dari Manajemen User.' },
        { name: 'Update Aplikasi', description: 'Menu Sistem → Update Aplikasi: per platform pilih Mati, Force update (app terkunci), atau Soft update (bisa ditunda 1–30 hari). Versi Terbaru diambil dari release notes yang sudah tayang di store dan wajib dicentang rollout 100%. Sasaran semua user atau maksimal 200 user, teks ID/EN, pratinjau layar app, riwayat perubahan. Setiap simpan wajib password admin. Di app butuh mobile ≥ 1.5.0.' },
        { name: 'Dashboard admin', description: 'Statistik ringkasan, status sistem, recent users, badge laporan open & request limit.' },
        { name: 'Permintaan Paket', description: 'Menu Pengguna → Permintaan Paket: daftar permintaan paket persetujuan (Trial) dengan tab status, aktivitas 30 hari, durasi per permintaan atau massal, Setujui/Tolak/Akhiri, ringkasan rating, dan setelan feedback & notifikasi. Persetujuan mengirim push, inbox, dan email.' },
        { name: 'Paket Premium & pembayaran', description: 'Daftar Paket memuat paket berbayar dan paket persetujuan (Trial) dengan kolom Cara aktif dan Durasi. Menu Pengguna → Paket Premium: status pembelian (Segera hadir / Tester saja / Dibuka), platform, daftar paket + harga (1 / 3 / 12 bulan, sekali bayar), dan pengaturan pembayaran (switch halaman pembayaran, kesiapan, URL, biaya, batas waktu, kuota analisa Premium). Pesanan dikendalikan server dengan pengaman sebelum pesanan dibuat; Premium hanya aktif dari webhook Payment Gateway yang terverifikasi. Setiap simpan wajib password admin.' },
        { name: 'Goals & Tracker', description: 'Menu Pengguna → Goals & Tracker: aktif/nonaktifkan fitur tanpa rilis ulang app, akses Gratis/Premium per fitur, target harian default, makro default, teks sheet Premium, ringkasan minat Premium, dan waitlist "Ingatkan saya" (Export CSV). Setiap simpan wajib password admin.' },
        { name: 'Manajemen user', description: 'CRUD, aktif/nonaktif, ubah daily limit, reset password (audit trail). Daftar menampilkan platform + versi app, bahasa, dan aktivitas terakhir; detail user menampilkan versi app (terakhir terlihat), riwayat versi, device dan browser saat mencatat lewat web, satu kartu per perangkat (versi app, status push, terakhir terlihat), gender & tanggal lahir (disamarkan, ikon mata untuk membuka), serta kartu Progres & Premium (target harian, status Premium, minat Premium), dengan tombol Beri/Cabut Premium manual (wajib password admin).' },
        { name: 'Riwayat analisa user', description: 'Lihat riwayat makanan per user, termasuk entri yang dihapus user (bertanda "Dihapus user", tidak dihitung di total). Entri terhapus disimpan 90 hari. Analisa dari screenshot, foto layar, atau gambar cetak diberi tanda kuning beserta alasannya.' },
        { name: 'Landing Builder', description: 'Atur 9 section landing + pengaturan global tanpa deploy; drag urutan, pratinjau desktop/mobile, alur Draf → Terbitkan, riwayat terbitan.' },
        { name: 'Dokumen legal', description: 'Rich text editor dwibahasa untuk Syarat & Ketentuan, Kebijakan Privasi, dan tipe custom.' },
        { name: 'Review Request Limit', description: 'Approve/reject pengajuan (alasan reject terstruktur), konfigurasi tier & rekening tujuan.' },
        { name: 'Blast Notifikasi', description: 'Broadcast via push (Expo), Telegram, atau email ke semua/user tertentu; terjadwal; tracking per penerima; duplikat blast & kirim ulang yang gagal. Push dwibahasa dengan gambar banner, ikon, tujuan ketuk (detail/halaman/tautan web), dan mode senyap; selalu masuk inbox user. Email disusun di editor blok layar penuh (header, teks, tombol, gambar; maks 5) dan isi halaman detail notifikasi push bisa disusun dengan editor yang sama, dua bahasa. User bisa dihentikan dari email blast lewat Detail user.' },
        { name: 'Whitelist Domain', description: 'Daftar domain yang boleh dibuka sebagai tautan web di blast push (gizku.com default). Divalidasi di form, server, dan saat blast terjadwal dikirim.' },
        { name: 'Telegram Bot', description: 'Konfigurasi & statistik bot dari backoffice, termasuk pesan bot saat maintenance (bisa diedit).' },
        { name: 'Laporan & Helpdesk', description: 'Satu inbox untuk laporan in-app dan email masuk; balas dari backoffice, pipeline 4 status. Label Feedback Paket menampilkan rating dan masa paket dari sheet feedback di app.' },
        { name: 'Pengaturan sistem', description: 'Limit global, API key, model AI, verifikasi email, maintenance, Closed Beta — setiap simpan wajib konfirmasi password admin.' },
        { name: 'Rilis & Fitur', description: 'Daftar fitur dan release notes web + mobile beserta versinya (halaman ini).' },
      ],
    },
    {
      group: 'Infrastruktur',
      items: [
        { name: 'Supabase', description: 'PostgreSQL (Drizzle ORM) + Storage untuk file upload.' },
        { name: 'Cron job', description: 'send-scheduled-blasts, prune-notifications, prune-deleted-meals & expire-premium-orders, dipicu Scheduled Tasks Coolify lewat scripts/cron.mjs (log per eksekusi + notifikasi gagal ke Telegram). Blast terjadwal dicek tiap 5 menit. Data pemakaian harian (daily_usage) disimpan permanen.' },
        { name: 'Vercel Analytics & Speed Insights', description: 'Page view dan web vitals otomatis. Merge ke main = deploy production.' },
        { name: 'CORS global', description: 'Middleware untuk semua /api/* agar bisa diakses aplikasi mobile.' },
        { name: 'Log ulasan Google Play (in-app review)', description: 'POST /api/app-events menyimpan event requested/completed/error/skipped dari app mobile ke tabel review_prompt_log (sql/026) untuk dashboard Metabase. likely_shown hanya perkiraan dari durasi.' },
      ],
    },
  ],
  mobile: [
    {
      group: 'Akun & Keamanan',
      items: [
        { name: 'Tampilan Gizku 2.0', description: 'Kartu ring harian, strip minggu, layar menganalisa dengan Batal, Foto ulang, dan perayaan 7 hari.' },
        { name: 'Registrasi / Login / Logout', description: 'Sama seperti web, termasuk checkbox wajib persetujuan Syarat & Ketentuan + Kebijakan Privasi.' },
        { name: 'Ubah password, lupa password', description: 'Ubah password dari Pengaturan; lupa password dari layar login atau dari layar Ubah Password, lewat tautan ke email akun.' },
        { name: 'Hapus akun', description: 'Dari halaman Pengaturan, dengan konfirmasi password. Data pribadi dihapus permanen; catatan pembayaran disimpan.' },
        { name: 'Izin analisa AI (iOS)', description: 'Sebelum analisa pertama, user diberi tahu data yang dikirim ke Anthropic dan harus menyetujui.', unreleasedIn: '1.5.0', onlyOn: 'ios' },
        { name: 'Profil', description: 'Halaman Profil dari kartu profil di Pengaturan: ubah email (alur verifikasi tetap), gender, dan tanggal lahir dalam satu form. Gender dan tanggal lahir dipakai untuk rata-rata kalori terbakar.' },
        { name: 'Foto aman saat sesi habis', description: 'Jika sesi login habis saat memotret/menganalisa, foto otomatis disimpan sebagai draft dan menunggu setelah login ulang.' },
        { name: 'Maintenance mode', description: 'Akses diblokir total saat backoffice mengaktifkan mode pemeliharaan.' },
        { name: 'Force & soft update', description: 'Diatur dari backoffice Update Aplikasi: layar penuh untuk versi yang sudah tidak bisa dipakai, atau ajakan di Riwayat yang bisa ditunda.' },
      ],
    },
    {
      group: 'Analisa & Riwayat',
      items: [
        { name: 'Scan makanan', description: 'Kamera atau galeri, dianalisa AI (Claude lewat API gizku-web).' },
        { name: 'Edit hasil analisa', description: 'Layar hasil analisa dengan ringkasan kalori & skor gizi, bar asal kalori, dan daftar menu. Koreksi dengan AI (lembar bawah) untuk re-analisa, atau Ubah menu (nama, porsi, kalori, makro, tambah/hapus menu, kembalikan ke hasil AI) langsung setelah scan maupun dari detail Riwayat, kapan saja.' },
        { name: 'Auto-save ke riwayat', description: 'Dengan status tersimpan yang jujur (Menyimpan / Tersimpan / Gagal, ketuk untuk coba lagi). Tanggal riwayat mengikuti waktu foto diambil.' },
        { name: 'Simpan sebagai Draft', description: 'Analisa gagal karena koneksi/server: foto disimpan di perangkat (maks. 3, yang terlama diganti) dan bisa dianalisa ulang dari Riwayat tanpa foto ulang.' },
        { name: 'Riwayat', description: 'Filter Semua/Draft, kalender pilih tanggal, mode 10 hari terakhir, pagination 10 per halaman, shimmer loading, sumber (app/web/Telegram).' },
      ],
    },
    {
      group: 'Progres & Target',
      items: [
        { name: 'Progres', description: 'Tab Progres di navigasi bawah melayang (menggantikan Pengaturan, yang pindah ke ikon gear di header) dengan badge "Baru" sampai dibuka. Tiga tab dengan pola sama: grafik, ringkasan 2 angka, lalu detail periode yang dipilih (ketuk batang atau tile). Harian: hari ini gratis, Premium melihat 6 hari terakhir. Mingguan (Premium): 4 minggu terakhir, Senin–Minggu. Bulanan (Premium): pencapaian % target tiap bulan Januari–Desember plus kalender asupan. Angka besar diringkas dan angka yang jauh di atas biasanya ditandai ⚠ dengan tooltip. Bila fitur dimatikan di backoffice, tab tetap ada dan halamannya menampilkan "belum tersedia". Butuh backend web ≥ 1.20.0.' },
        { name: 'Target harian', description: 'Atur target kalori (gratis) dan makro protein/karbo/lemak (Premium); target mingguan dan bulanan mengikuti.' },
        { name: 'Rata-rata kalori terbakar', description: 'Satu baris di kartu progres harian (acuan AKG Kemenkes 2019, dari gender dan umur) dengan tooltip perbandingan terhadap asupan hari yang dipilih. Gender dan tanggal lahir wajib diisi sebelum membuka Progres.' },
        { name: 'Gizku Premium (segera hadir)', description: 'Sheet info "Segera hadir" dengan "Ingatkan saya saat tersedia"; pilihan user tercatat di backoffice. Setelah pembelian dibuka dari backoffice, sheet ini berubah jadi ajakan "Lihat paket".' },
        { name: 'Paket Trial', description: 'Paket Premium gratis lewat persetujuan admin: minta dari Pilih paket, layar Permintaan terkirim, sheet Premium aktif setelah disetujui, badge Premium biasa, "Paket Trial" di kartu Pengaturan, Profil, dan Status Premium, serta sheet feedback (rating + komentar) di tengah dan menjelang akhir paket. Butuh backend web ≥ 1.25.0.' },
        { name: 'Langganan Premium', description: 'Pilih paket 1 / 3 / 12 bulan (sekali bayar, tanpa perpanjangan otomatis), ringkasan pembayaran, pembayaran lewat webview milik penyedia pembayaran (app hanya membuka URL dan daftar host dari server), layar hasil (berhasil / menunggu + hitung mundur / gagal), Status Premium + riwayat pembayaran, badge Premium di Pengaturan dan Profil. Dibuka per platform dari backoffice Paket Premium; saat belum siap tampil "Pembayaran belum tersedia" tanpa pesanan. Butuh backend web ≥ 1.23.1.' },
      ],
    },
    {
      group: 'Limit & Integrasi',
      items: [
        { name: 'Request Kenaikan Limit Analisa', description: 'Pilih paket, kode unik, upload bukti transfer; lihat status & ledger penggunaan.' },
        { name: 'Kartu limit di Pengaturan', description: 'Ringkas: pemakaian hari ini (mis. 1/3), bar, sisa analisa dan paket aktif, tombol Ajukan Penambahan, dan tombol ikon Riwayat Limit di sampingnya.' },
        { name: 'Koneksi Telegram', description: 'Generate kode OTP, link/unlink; foto yang dikirim ke bot tercatat ke riwayat. Diputus otomatis saat password akun diganti atau direset.' },
        { name: 'Push notification', description: 'Terima blast dari admin; registrasi token otomatis, tracking klik/dibaca.' },
        { name: 'Halaman Notifikasi (inbox)', description: 'Ikon lonceng di header dengan badge belum dibaca. Inbox dari server (sinkron antar perangkat): grup tanggal, filter belum dibaca, swipe tandai dibaca/belum dibaca, Baca semua + Urungkan, banner bila push dimatikan. Tautan web dibuka di webview dalam app (dibatasi whitelist domain). Notifikasi >3 bulan dihapus otomatis.' },
      ],
    },
    {
      group: 'Lainnya',
      items: [
        { name: 'Dwibahasa (Indonesia/English)', description: 'Seluruh UI, hasil analisa AI, dan konten legal mengikuti bahasa di Pengaturan.' },
        { name: 'Dokumen legal & Tentang Aplikasi', description: 'Syarat & Ketentuan, Kebijakan Privasi, dokumen custom dari backoffice.' },
        { name: 'Kirim laporan / masukan', description: 'Dari Pengaturan, masuk ke Laporan & Helpdesk backoffice.' },
        { name: 'Analytics', description: 'Google Analytics 4 (Measurement Protocol) dengan parameter platform android/ios.' },
        { name: 'Ulasan Google Play (in-app review)', description: 'Setelah user menekan Selesai pada hasil analisa yang tersimpan dan tidak dikoreksi, app menawarkan kartu ulasan bawaan Google Play (Android production saja; min. 3 analisa, 2 hari, jeda 90 hari, maks. 3 percobaan). Eventnya dicatat ke backend untuk Metabase.' },
        { name: 'Ubah tanggal makan', description: 'Dalam 24 jam setelah scan: pindahkan catatan ke hari ini sampai 6 hari lalu dan ubah jam makan. Tidak bisa ke masa depan. Setelah 24 jam tombol tetap terlihat tetapi hanya menampilkan penjelasan. Butuh backend web ≥ 1.13.0.' },
        { name: 'Versi app & perangkat ke backoffice', description: 'App mengirim versi, platform, build, dan ID instalasi acak di setiap request plus heartbeat saat dibuka, sehingga backoffice menampilkan versi app, waktu terakhir terlihat, dan satu kartu per perangkat dengan presisi.' },
      ],
    },
  ],
}

export const RELEASES: Record<Platform, Release[]> = {
  web: [
    {
      version: '2.3.1',
      date: '2026-12-30',
      changes: [
        { type: 'chore', text: 'Catatan rilis mobile diperbarui: 2.1.0 tayang di Google Play.' },
      ],
    },
    {
      version: '2.3.0',
      date: '2026-12-30',
      note: 'Verifikasi 2 langkah admin mati secara default. Sebelum menyalakannya, isi env ADMIN_TELEGRAM_CHAT_ID dan tekan Start di bot Gizku. Darurat: env ADMIN_2FA_DISABLED=true.',
      changes: [
        { type: 'feat', text: 'Backoffice: verifikasi 2 langkah opsional saat login admin, lewat kode Telegram dengan kode cadangan sekali pakai.' },
      ],
    },
    {
      version: '2.2.1',
      date: '2026-12-30',
      changes: [
        { type: 'chore', text: 'Catatan rilis mobile diperbarui: 1.5.0 tayang di Google Play, 2.0.0 ikut rilis di 2.1.0.' },
      ],
    },
    {
      version: '2.2.0',
      date: '2026-12-30',
      note: 'Jalankan sql/037_meals_web_client.sql sebelum deploy.',
      changes: [
        { type: 'feat', text: 'Detail user menampilkan device dan browser yang dipakai saat mencatat makanan lewat web.' },
      ],
    },
    {
      version: '2.1.1',
      date: '2026-12-29',
      changes: [
        { type: 'improve', text: 'Layar Ubah Password punya link "Lupa password?" yang mengirim tautan reset ke email akun tanpa perlu keluar dulu.' },
      ],
    },
    {
      version: '2.1.0',
      date: '2026-12-26',
      note: 'Sebelum deploy, pastikan env JWT_SECRET, CRON_SECRET, dan TELEGRAM_WEBHOOK_SECRET terisi (kalau kosong, fiturnya sekarang ditolak). Admin harus login ulang bila password admin diganti. Opsional: ADMIN_TELEGRAM_CHAT_ID, APP_GA_MEASUREMENT_ID, APP_GA_API_SECRET.',
      changes: [
        { type: 'improve', text: 'Pengamanan akun, backoffice, dan server diperketat.' },
        { type: 'feat', text: 'Landing: tombol ajakan muncul setelah piring dicoba dan di penutup, kartu foto menampilkan layar app, dan halaman di HP lebih pendek.' },
        { type: 'fix', text: 'Landing: header menempel saat digulir sesuai setelan, serta jarak penutup dan posisi tombol toko di HP dirapikan.' },
        { type: 'improve', text: 'Ganti password dan email sekarang meminta password akun. App mobile lama diarahkan untuk update atau memakai gizku.com.' },
        { type: 'improve', text: 'Password baru minimal 8 karakter, foto maksimal 5 MB, dan percobaan login yang berulang dibatasi.' },
        { type: 'fix', text: 'Kuota analisa dihitung saat analisa dimulai dan dikembalikan bila AI gagal. Foto bukan makanan tidak memotong kuota maksimal 5 kali sehari.' },
      ],
    },
    {
      version: '2.0.0',
      date: '2026-12-25',
      note: 'Gizku 2.0. Jalankan sql/032_meals_replaced_by.sql, sql/033_users_pending_email.sql, sql/034_blast_email_blocks.sql, sql/035_email_blast_stopped.sql, dan sql/036_blast_detail_blocks.sql sebelum deploy (staging sudah, production belum). Landing yang sudah tayang tetap tampil; halaman /en baru aktif setelah draf 2.0 dimuat dan diterbitkan dari builder. Ekspor baris landing_page sebelum menerbitkan, karena versi 1.29.x tidak bisa membaca dokumen landing baru.',
      changes: [
        { type: 'feat', text: 'Tampilan baru di web app, landing, dan backoffice: warna hijau dan lemon, komponen serta teks disamakan dengan app.' },
        { type: 'feat', text: 'Foto yang ditandai (screenshot, foto layar, cetakan) memberi peringatan dan bisa Foto ulang: hasil baru menimpa yang lama, kuota tetap terpotong.' },
        { type: 'feat', text: 'Ganti email lebih aman: email lama tetap aktif sampai email baru diverifikasi, bisa kirim ulang atau dibatalkan.' },
        { type: 'feat', text: 'Kuota habis dibedakan dari AI sibuk; layar menganalisa menampilkan persen dan tombol Batal.' },
        { type: 'feat', text: 'API: ringkasan per hari, Riwayat 10 hari, penggantian meal (replacesId), dan kode KUOTA_HABIS / AI_SIBUK. App lama tetap jalan.' },
        { type: 'feat', text: 'Landing dua bahasa (Indonesia dan English di /en) dengan piring interaktif; builder bisa mengisi kedua bahasa.' },
        { type: 'feat', text: 'Landing menawarkan versi Inggris lewat banner kepada pengunjung yang zona waktu perangkatnya di luar Indonesia.' },
        { type: 'feat', text: 'Backoffice: cari user berdasarkan username atau email.' },
        { type: 'improve', text: 'Backoffice: detail user dalam satu halaman, Buat blast per langkah, Pengaturan dikelompokkan, dashboard tetap tampil bila sebagian data gagal dimuat, tabel tidak terpotong.' },
      ],
    },
    {
      version: '1.29.1',
      date: '2026-12-24',
      changes: [
        { type: 'chore', text: 'Release notes mobile 1.5.0: perbaikan titik merah lonceng notifikasi.' },
      ],
    },
    {
      version: '1.29.0',
      date: '2026-12-24',
      note: 'Jalankan sql/031_app_update_log.sql sebelum deploy (staging dulu, lalu production). Tanpa migrasi ini halaman Update Aplikasi gagal memuat. App lama tidak terpengaruh; force / soft update di app butuh app mobile ≥ 1.5.0 dan baru bisa dipakai saat versi sesudah 1.5.0 tayang.',
      changes: [
        { type: 'feat', text: 'Menu baru Sistem → Update Aplikasi: atur force update atau soft update per platform (Android dan iOS terpisah), untuk semua user atau maksimal 200 user tertentu, lengkap dengan teks ID/EN, pratinjau layar app, dan riwayat perubahan. Setiap simpan wajib password admin.' },
        { type: 'feat', text: 'API app: GET /api/app-update menjawab apakah versi app harus atau diajak update. Token opsional dan tidak pernah dibalas 401.' },
        { type: 'improve', text: 'Rilis & Fitur: versi mobile menampilkan store mana yang sudah tayang.' },
      ],
    },
    {
      version: '1.28.5',
      date: '2026-12-24',
      changes: [
        { type: 'chore', text: 'Release notes mobile 1.5.0: fitur Premium di iOS tampil dengan label Segera hadir.' },
      ],
    },
    {
      version: '1.28.4',
      date: '2026-12-23',
      changes: [
        { type: 'chore', text: 'Release notes mobile 1.5.0: perbaikan build iOS.' },
      ],
    },
    {
      version: '1.28.3',
      date: '2026-12-22',
      changes: [
        { type: 'fix', text: 'Akun yang dinonaktifkan langsung kehilangan akses di semua API, dan bot Telegram tidak lagi menyimpan ke akun itu. Setiap ganti atau reset password kini juga memutus koneksi Telegram; hubungkan ulang dari Pengaturan.' },
      ],
    },
    {
      version: '1.28.2',
      date: '2026-12-22',
      changes: [
        { type: 'chore', text: 'Release notes mobile: versi 1.3.0 dan 1.4.0 ditandai sudah rilis di Google Play, dan fitur-fiturnya tidak lagi bertanda belum rilis di /admin/releases.' },
      ],
    },
    {
      version: '1.28.1',
      date: '2026-12-22',
      changes: [
        { type: 'fix', text: 'Setelah password diganti, direset lewat email, atau direset admin, sesi login lama di semua perangkat langsung berakhir dan notifikasi push ke perangkat itu berhenti sampai login lagi. Perangkat yang sudah login sebelum pembaruan ini hanya terdampak kalau password akunnya diubah sesudah login tersebut.' },
      ],
    },
    {
      version: '1.28.0',
      date: '2026-12-22',
      note: 'Jalankan sql/030 di database sebelum deploy.',
      changes: [
        { type: 'feat', text: 'Lupa password kini lewat tautan ke email akun (berlaku 60 menit, sekali pakai). Kalau diminta lewat username, email tujuan ditampilkan tersamar; akun tanpa email diarahkan ke support. Di app mobile butuh versi 1.5.0; versi lama diarahkan ke gizku.com.' },
      ],
    },
    {
      version: '1.27.0',
      date: '2026-12-22',
      note: 'Jalankan sql/029 di database sebelum deploy.',
      changes: [
        { type: 'feat', text: 'User bisa menghapus akunnya dari app (butuh app mobile 1.5.0). Data pribadi, riwayat, foto, laporan, dan koneksi Telegram dihapus; catatan pembayaran disimpan tanpa data pengirim.' },
        { type: 'feat', text: 'Backoffice menandai user yang menghapus akunnya dengan "Minta hapus"; akunnya tidak bisa diaktifkan atau direset password lagi.' },
      ],
    },
    {
      version: '1.26.1',
      date: '2026-12-22',
      changes: [
        { type: 'fix', text: 'Reset password dari halaman login dimatikan sementara karena tidak meminta bukti kepemilikan akun. Pengguna yang lupa password diarahkan ke support@gizku.com (admin bisa mereset dari backoffice).' },
      ],
    },
    {
      version: '1.26.0',
      date: '2026-12-17',
      note: 'Setelah deploy: jalankan `node scripts/upgrade-password-hash.mjs` di container app (hanya menghitung), lalu ulangi dengan `--apply`. Sesudah itu jangan rollback ke versi di bawah 1.26.0, karena versi lama tidak bisa membaca format password yang baru.',
      changes: [
        { type: 'improve', text: 'Penyimpanan password user diperkuat (scrypt dengan salt per user). User tidak perlu ganti password atau login ulang, dan app mobile versi lama tetap bisa login.' },
      ],
    },
    {
      version: '1.25.5',
      date: '2026-12-17',
      changes: [
        { type: 'fix', text: 'Pengecekan akses di API backoffice diperketat.' },
      ],
    },
    {
      version: '1.25.4',
      date: '2026-12-13',
      note: 'Setelah deploy: buat Scheduled Tasks di app Coolify (production dan staging) sesuai tabel /api/cron/* di README, aktifkan notifikasi kegagalan scheduled task ke Telegram, pastikan CRON_SECRET terisi, lalu matikan semua job di cron-job.org setelah eksekusi pertama sukses.',
      changes: [
        { type: 'improve', text: 'Blast notifikasi terjadwal kini terkirim paling lambat 5 menit setelah jam yang dipilih admin (sebelumnya cron hanya jalan sekali sehari, jadi blast bisa telat sampai 24 jam).' },
        { type: 'chore', text: 'Cron dipicu dari server sendiri lewat Scheduled Tasks Coolify (skrip scripts/cron.mjs), menggantikan cron-job.org. Setiap eksekusi tercatat di log Coolify, dan kegagalan (HTTP error, app mati, timeout) dikirim sebagai notifikasi.' },
      ],
    },
    {
      version: '1.25.3',
      date: '2026-12-13',
      note: 'Setelah deploy, matikan job pemicu /api/cron/prune-old-usage di cron-job.org (endpoint ini sudah dihapus dan akan membalas 404).',
      changes: [
        { type: 'chore', text: 'Data pemakaian analisa harian (daily_usage) kini disimpan permanen untuk analisa jangka panjang Premium dan Goals; cron prune-old-usage yang menghapusnya setelah 90 hari dihapus. Riwayat Limit tetap menampilkan 90 hari terakhir. Data sebelum 15 September 2026 sudah terhapus sebelumnya dan tidak bisa dikembalikan.' },
      ],
    },
    {
      version: '1.25.2',
      date: '2026-12-13',
      changes: [
        { type: 'improve', text: 'Halaman Pengaturan web kini sama dengan app mobile: kartu profil, kartu Limit analisa ringkas (pemakaian hari ini, bar, sisa analisa, tombol Ajukan Penambahan + tombol ikon Riwayat Limit), lalu dua grup menu (Telegram, password, email, masukan; Bahasa, Tentang, Logout).' },
      ],
    },
    {
      version: '1.25.1',
      date: '2026-12-13',
      changes: [
        { type: 'improve', text: 'Web app: tombol Pengaturan pindah ke pojok kanan atas Riwayat dan Progres (sama dengan app mobile). Navigasi bawah kini berisi Riwayat dan Progres; Pengaturan jadi halaman sendiri dengan tombol kembali ke tab asal.' },
        { type: 'fix', text: 'Tombol tanggal "Hari Ini" di Riwayat web kini membuka pemilih tanggal saat diklik di mana pun (sebelumnya sering tidak merespons, terutama di desktop).' },
        { type: 'fix', text: 'User yang sudah login dan membuka beranda tidak lagi diarahkan ke halaman 404 (/catat): alamat lama /catat, /main, dan /progres diarahkan ke Riwayat atau Progres.' },
      ],
    },
    {
      version: '1.25.0',
      date: '2026-12-13',
      note: 'Jalankan sql/028_premium_plan_approval.sql sebelum deploy (staging dulu, lalu production). Tanpa migrasi ini halaman Laporan & Helpdesk, Paket Premium, dan API Premium gagal memuat karena kolom baru belum ada. Dibutuhkan app mobile ≥ 1.4.0 untuk paket Trial; app lama tidak menerima paket persetujuan.',
      changes: [
        { type: 'feat', text: 'Paket Trial (Premium lewat persetujuan admin): satu baris baru di Daftar Paket dengan cara aktif "Persetujuan admin", durasi dalam hari (default 14), gratis. User meminta dari app, admin menyetujui atau menolak. Saat disetujui, Premium langsung aktif dan user dikabari lewat push, halaman Notifikasi, dan email.' },
        { type: 'feat', text: 'Halaman baru Permintaan Paket di backoffice (grup Pengguna, dengan badge jumlah menunggu): tab Menunggu, Disetujui, Ditolak, Semua; cari user; aktivitas 30 hari per user; ubah durasi per permintaan atau massal; Setujui, Tolak, Akhiri; ringkasan dan setelan paket persetujuan (feedback, jeda minta lagi, sekali per akun, notifikasi).' },
        { type: 'feat', text: 'Feedback paket: user paket Trial diminta memberi rating 1–5 dan komentar pada hari ke-3 dan 2 hari sebelum berakhir. Masuk ke Laporan & Helpdesk dengan label baru Feedback Paket (pill "Feedback · Trial" + bintang, detail tahap dan masa paket).' },
        { type: 'feat', text: 'Tab Progres di web: halaman info yang menjelaskan isi Progres (Gratis dan Premium) dan 3 langkah membukanya di aplikasi. Tanpa tombol download dan tanpa pembelian Premium di web.' },
        { type: 'improve', text: 'Daftar Paket di Paket Premium: kolom Cara aktif dan Durasi, banner saat hanya paket persetujuan yang aktif, dan pratinjau "1, 3 & 12 bulan · Segera". Label hemat di pratinjau kini hijau muda.' },
        { type: 'improve', text: 'Permintaan Paket dan Laporan & Helpdesk menampilkan baris memuat, bar galat dengan tombol Muat ulang saat koneksi bermasalah, dan state kosong khusus untuk filter Feedback Paket.' },
        { type: 'fix', text: 'Cabut Premium di Detail User kini juga mengakhiri paket Trial yang masih berjalan.' },
        { type: 'chore', text: 'API app: GET /api/premium?action=plans memuat kind, durationDays, request.state, dan catalog; POST ?action=request|feedback|feedback_dismiss|welcome_seen; GET ?action=feedback_prompt|web_info; status memuat requestedOrder, feedback, dan welcome. Config Progres memuat premiumSale.catalog, trialDays, premiumDailyQuota. Checkout menolak paket persetujuan (400 use_request).' },
      ],
    },
    {
      version: '1.24.0',
      date: '2026-12-12',
      note: 'Tidak ada migrasi SQL. Tidak ada perubahan API untuk app mobile.',
      changes: [
        { type: 'improve', text: 'Ikon baru khas Gizku (gaya solid) di seluruh web app user, sama dengan app mobile. Logo Telegram tetap.' },
        { type: 'improve', text: 'Navigasi bawah baru seperti di app: melayang, pil kaca berisi Riwayat dan Pengaturan (tab aktif ditandai pil hijau muda), dan tombol kamera bulat terpisah di kanan. Tombol kamera kini beranimasi: ikon berputar jadi X, lalu pilihan Pilih dari Galeri dan Ambil Foto muncul bergiliran dari bawah; tutup dengan tombol X, ketuk area gelap, atau Esc.' },
        { type: 'improve', text: 'Animasi loading baru: spinner cincin G di tombol dan saat menganalisa foto; berhenti bila perangkat memakai "kurangi gerakan".' },
      ],
    },
    {
      version: '1.23.1',
      date: '2026-12-05',
      changes: [
        { type: 'fix', text: 'Klik "Ingatkan saya saat tersedia" dari halaman pembayaran Premium dan kartu Premium di Pengaturan/Profil kini tercatat di backoffice Goals & Tracker (sumber baru: Pembayaran belum tersedia, Kartu Pengaturan, Kartu Profil).' },
      ],
    },
    {
      version: '1.23.0',
      date: '2026-12-05',
      note: 'Jalankan sql/027_premium_orders.sql sebelum deploy (staging dulu, lalu production). Freeze migrasi SQL: butuh persetujuan pemilik produk dan harus dijalankan di kedua database. Default aman: pembelian "Segera hadir" dan pembayaran nonaktif, jadi user tidak melihat perubahan sampai admin membukanya di Paket Premium. Staging: isi PAYMENT_SANDBOX=1 untuk uji end-to-end dengan halaman pembayaran placeholder; production jangan. App mobile ≥ 1.4.0 diperlukan untuk alur beli.',
      changes: [
        { type: 'feat', text: 'Alur beli Premium siap dari sisi server: paket sekali bayar 1 / 3 / 12 bulan (masa aktif bulan kalender, perpanjangan menyambung dari tanggal berakhir), pesanan dengan harga yang di-snapshot server, status menunggu / berhasil / gagal / kedaluwarsa / dibatalkan, dan riwayat pembayaran. App tidak pernah mengaktifkan Premium sendiri; hanya konfirmasi pembayaran yang diverifikasi server (webhook bertanda tangan, nominal harus cocok, idempoten).' },
        { type: 'feat', text: 'Menu baru Paket Premium di backoffice (grup Pengguna): status pembelian Segera hadir / Tester saja (daftar email) / Dibuka, platform Android dan iOS terpisah, daftar paket + harga, dan kartu Pembayaran dengan switch Halaman pembayaran aktif, kotak Siap / Belum siap, biaya layanan, batas waktu bayar, URL halaman pembayaran dan URL kembali. Menghubungkan Payment Gateway nanti cukup lewat backend dan backoffice tanpa rilis app baru.' },
        { type: 'feat', text: 'Pengaman: pesanan hanya dibuat kalau status pembelian, platform, switch pembayaran, dan provider/URL valid. Kalau belum siap, app menampilkan "Pembayaran belum tersedia" dan tidak ada pesanan atau tagihan yang dibuat.' },
        { type: 'improve', text: 'Kuota analisa Premium (default 10 per hari, bisa diubah di Paket Premium) berlaku di app, web, dan bot Telegram: saat Premium aktif limit harian naik ke kuota itu, tanpa pernah menurunkan limit khusus yang lebih tinggi. Respons config app membawa canBuy dan harga mulai per bulan.' },
        { type: 'chore', text: 'Halaman pembayaran placeholder /pay/checkout/[orderId] dan /pay/return, endpoint simulasi sandbox (hanya staging), webhook /api/payments/webhook/[provider] (dikecualikan dari maintenance), dan cron kedaluwarsa pesanan.' },
      ],
    },
    {
      version: '1.22.1',
      date: '2026-12-05',
      note: 'Tidak ada migrasi SQL. Tidak ada perubahan API untuk app mobile.',
      changes: [
        { type: 'improve', text: 'Backoffice › Rilis: fitur mobile yang sudah ada di main tetapi belum dirilis ke store (Progres, Target harian, Rata-rata kalori terbakar, Premium segera hadir, Profil, dan Ulasan Google Play) kini diberi badge "Belum rilis · vX.Y.Z" di Daftar fitur. Tes memastikan penanda dihapus begitu rilisnya berstatus released.' },
      ],
    },
    {
      version: '1.22.0',
      date: '2026-12-05',
      note: 'Jalankan sql/026_review_prompt_log.sql sebelum deploy (staging dulu, lalu production) — pengecualian freeze migrasi SQL, disetujui pemilik produk. Tanpa migrasi, endpoint tetap membalas ok tetapi event tidak tersimpan. Setelah migrasi, jalankan "Sync database schema" di Metabase.',
      changes: [
        { type: 'feat', text: 'Endpoint baru POST /api/app-events (butuh login) menerima event Google Play in-app review dari app mobile — requested, completed (duration_ms + likely_shown, perkiraan karena Google tidak memberi tahu apakah kartu tampil), error, dan skipped (few_saved | too_soon | max_attempts | cooldown) — dan menyimpannya ke tabel baru review_prompt_log bersama user, ID perangkat, platform, dan versi app dari header X-App-*. Event tidak dikenal ditolak 400; body > 2 KB ditolak 413; kegagalan simpan tidak pernah menggagalkan request.' },
      ],
    },
    {
      version: '1.21.0',
      date: '2026-12-05',
      note: 'Tidak ada migrasi SQL. Tidak ada perubahan API untuk app mobile.',
      changes: [
        { type: 'feat', text: 'Detail User di backoffice kini punya tombol Beri Premium (7 / 30 / 90 / 365 hari) dan Cabut Premium untuk QA dan beta sebelum pembelian dibuka, tanpa perlu menjalankan SQL. Wajib password admin; user perlu membuka ulang app untuk melihat perubahannya.' },
      ],
    },
    {
      version: '1.20.0',
      date: '2026-12-05',
      note: 'Tidak ada migrasi SQL. Semua field API baru bersifat tambahan, app mobile 1.3.0 lama tetap berjalan (kecuali: user gratis yang meminta Progres Harian untuk hari selain hari ini kini mendapat 403 premium_required). Tampilan baru Progres butuh app mobile ≥ 1.3.0 (build terbaru, masih unreleased).',
      changes: [
        { type: 'feat', text: 'Progres Harian kini punya jendela 6 hari (hari ini + 5 hari sebelumnya) dengan rata-rata 5 hari lalu dan jumlah hari sesuai target. User gratis hanya menerima data hari ini; angka hari lain tidak dikirim.' },
        { type: 'feat', text: 'Progres Mingguan kini 4 minggu terakhir (Senin–Minggu) dengan ringkasan minggu sesuai target, dan Progres Bulanan kini 12 bulan Januari–Desember tahun berjalan dengan pencapaian % dari target tiap bulan. Bulan berjalan dibandingkan dengan target s/d hari ini.' },
        { type: 'feat', text: 'Backoffice Goals & Tracker: baris akses baru "Harian 5 hari sebelumnya" (Gratis/Premium, tampil/sembunyi) dan klik CTA dari grafik harian tercatat sebagai sumber terpisah di Waitlist Premium. Config lama tetap terbaca (default: Premium).' },
      ],
    },
    {
      version: '1.19.1',
      date: '2026-12-04',
      note: 'Tidak ada migrasi SQL. Mobile tidak perlu update (field baru hanya tambahan di hasil analisa). Shadow mode: belum ada foto yang diblokir; sudah diuji di staging. Perubahan yang sama sudah lebih dulu dirilis ke production sebagai hotfix 1.18.2.',
      changes: [
        { type: 'improve', text: 'Analisa foto (app, web, dan bot Telegram) kini mencatat sumber gambar: foto langsung, screenshot (mis. Instagram atau aplikasi pesan antar), foto dari layar, atau foto gambar cetak. Hasil analisa, kuota, dan tampilan user tidak berubah; datanya dipakai untuk memutuskan aturan blokir berikutnya.' },
        { type: 'improve', text: 'Backoffice → Riwayat analisa user menandai analisa yang bukan dari foto langsung (screenshot, foto layar, gambar cetak) dengan banner kuning beserta alasan dari AI.' },
      ],
    },
    {
      version: '1.19.0',
      date: '2026-12-04',
      note: 'Jalankan sql/025 sebelum deploy (staging dulu, lalu production). Dibutuhkan app mobile ≥ 1.3.0 untuk fitur Progres; app lama tetap berjalan (semua field baru bersifat tambahan). Untuk QA Premium sebelum pembelian dibuka, isi manual: UPDATE users SET premium_until = now() + interval \'30 days\' WHERE username = \'...\'.',
      changes: [
        { type: 'feat', text: 'API Progres & target harian untuk app: ringkasan harian, mingguan (Senin–Minggu), dan bulanan (kalender + 7 minggu) dengan batas hari WIB dan meal terhapus diabaikan. Mingguan, bulanan, dan target makro bisa dikunci Premium (403 premium_required untuk user gratis).' },
        { type: 'feat', text: 'Profil user kini menyimpan gender dan tanggal lahir; rata-rata kalori terbakar dihitung server dari tabel AKG Kemenkes 2019. Target kalori & makro disimpan per user, dengan batas dan makro default yang diatur dari backoffice.' },
        { type: 'feat', text: 'Menu baru Goals & Tracker di backoffice (grup Pengguna): aktif/nonaktifkan fitur tanpa rilis ulang app, akses Gratis/Premium per fitur, target default, makro default, teks sheet Premium, ringkasan minat Premium, dan waitlist "Ingatkan saya" dengan Export CSV. Setiap simpan wajib password admin.' },
        { type: 'feat', text: 'Detail User menampilkan Gender dan Tanggal lahir (disamarkan, ikon mata untuk membuka) dan kartu baru "Progres & Premium" (status Premium, minat Premium, target harian, makro).' },
      ],
    },
    {
      version: '1.18.2',
      date: '2026-12-04',
      note: 'Hotfix terpisah dari develop: hanya fitur pencatatan sumber gambar (sudah diuji di staging sebagai 1.19.1). Tidak ada migrasi SQL. Mobile tidak perlu update (field baru hanya tambahan di hasil analisa). Shadow mode: belum ada foto yang diblokir.',
      changes: [
        { type: 'improve', text: 'Analisa foto (app, web, dan bot Telegram) kini mencatat sumber gambar: foto langsung, screenshot (mis. Instagram atau aplikasi pesan antar), foto dari layar, atau foto gambar cetak. Hasil analisa, kuota, dan tampilan user tidak berubah; datanya dipakai untuk memutuskan aturan blokir berikutnya.' },
        { type: 'improve', text: 'Backoffice → Riwayat analisa user menandai analisa yang bukan dari foto langsung (screenshot, foto layar, gambar cetak) dengan banner kuning beserta alasan dari AI.' },
      ],
    },
    {
      version: '1.18.1',
      date: '2026-11-30',
      note: 'Tidak ada perubahan perilaku selama STORAGE_DRIVER tidak diisi (default supabase). Uji upload/hapus hero image, lampiran laporan, dan blast dengan gambar di preview sebelum merge ke main.',
      changes: [
        { type: 'chore', text: 'Persiapan pindah hosting ke Biznet Gio + Coolify: upload gambar dan lampiran bisa memakai S3-compatible storage (NEO Object Storage) lewat STORAGE_DRIVER=s3, dengan path file yang sama seperti sebelumnya.' },
        { type: 'chore', text: 'Vercel Analytics dan Speed Insights dihapus; Google Analytics tetap jalan.' },
        { type: 'chore', text: 'Label environment di banner staging dan backoffice bisa diatur lewat NEXT_PUBLIC_INFRA_LABEL, dan halaman Releases membaca commit dari SOURCE_COMMIT (Coolify) atau Vercel.' },
      ],
    },
    {
      version: '1.18.0',
      date: '2026-11-24',
      note: 'Tidak ada migrasi SQL. Mobile tidak terpengaruh.',
      changes: [
        { type: 'feat', text: 'Bot Telegram kini ikut maintenance: saat Mode Maintenance aktif, semua pesan dan foto dijawab pesan maintenance dan tidak diproses (kuota tidak terpotong). Teks pesan bisa diedit di backoffice Telegram Bot → "Pesan Maintenance" dengan variabel {title} dan {description}; kosongkan untuk memakai default.' },
        { type: 'fix', text: 'Maintenance mode kini juga memblokir /api/telegram/link dan /api/telegram/verify (hubungkan akun Telegram dari app); hanya webhook bot yang dikecualikan.' },
      ],
    },
    {
      version: '1.17.1',
      date: '2026-11-24',
      note: 'Tidak ada migrasi SQL. Mobile tidak perlu update: app yang sudah rilis sudah logout otomatis dan membuka halaman maintenance begitu menerima respons 503 dengan field maintenance.',
      changes: [
        { type: 'fix', text: 'Maintenance mode kini memblokir seluruh API user (riwayat, profil, limit, laporan, notifikasi, push, dll.), bukan hanya login/register dan scan. Sebelumnya user yang sudah login tetap bisa beraktivitas; kini setiap request mereka dijawab 503 sehingga app mobile otomatis logout dan menampilkan halaman maintenance. Backoffice, cron, webhook, bot Telegram, dan konten publik tetap berjalan.' },
        { type: 'fix', text: 'Keamanan: hapus riwayat makanan dari backoffice (delete_meal) kini wajib login admin; sebelumnya endpoint ini tidak memeriksa autentikasi.' },
      ],
    },
    {
      version: '1.17.0',
      date: '2026-11-24',
      note: 'Jalankan sql/024_meals_deleted_at.sql SEBELUM deploy (staging dulu, lalu production). Kode baru memfilter kolom deleted_at di setiap query meals, jadi deploy tanpa migrasi membuat API riwayat, dashboard admin, dan bot Telegram error. Riwayat yang sudah dihapus user sebelum rilis ini sudah hilang permanen dan tidak bisa ditampilkan. Mobile tidak perlu diubah.',
      changes: [
        { type: 'feat', text: 'Backoffice Riwayat user kini menampilkan makanan yang dihapus user: kartu diberi banner "Dihapus user" beserta waktu hapusnya, judul dicoret, dan tombol Hapus admin disembunyikan. Hanya yang dihapus setelah rilis ini yang muncul.' },
        { type: 'improve', text: 'Riwayat yang dihapus user tidak dihitung di mana pun: total kalori dan jumlah makanan user, ringkasan hari ini, statistik dashboard admin, statistik Telegram, metrik landing, dan deteksi duplikat foto. User tidak bisa melihat atau mengubah entri yang sudah dihapus.' },
        { type: 'chore', text: 'Hapus riwayat oleh user kini soft-delete (kolom meals.deleted_at). Cron baru prune-deleted-meals menghapus permanen entri yang dihapus lebih dari 90 hari, setiap hari pukul 03.30 UTC.' },
      ],
    },
    {
      version: '1.16.0',
      date: '2026-11-24',
      changes: [
        { type: 'feat', text: 'Pengaturan sistem: pilihan model AI kini mencakup generasi terbaru Claude Haiku 5.5, Sonnet 5.5, dan Opus 5.5. Admin bisa beralih ke Haiku 5.5 (lebih cepat dan hemat biaya) tanpa deploy. Model sebelumnya tetap tersedia di grup "Generasi Sebelumnya" dan model yang sedang aktif tidak berubah sampai admin menyimpannya.' },
      ],
    },
    {
      version: '1.15.0',
      date: '2026-11-22',
      note: 'Perubahan perilaku: batas hari kini WIB (UTC+7), sebelumnya UTC. Saat deploy, di jendela 00.00 sampai 07.00 WIB user bisa mendapat kuota harian baru satu kali karena tanggal pemakaian bergeser dari tanggal UTC ke tanggal WIB. Tidak perlu migrasi SQL.',
      changes: [
        { type: 'improve', text: 'Semua batas hari mengacu ke WIB (UTC+7, tanpa DST): kuota harian user berganti pukul 00.00 WIB (sebelumnya 07.00 WIB), "hari ini" di ringkasan dan Telegram, filter tanggal dan jendela N hari di Riwayat (app dan backoffice), statistik harian dan mingguan Telegram, serta hitungan bulan di Review Request Limit. Catatan makan antara 00.00 dan 07.00 WIB kini muncul di hari yang benar saat difilter.' },
        { type: 'improve', text: 'Hari persetujuan dan akhir periode paket limit di ledger Riwayat Limit dihitung menurut tanggal WIB.' },
        { type: 'chore', text: 'Helper tanggal WIB terpusat di lib/utils (wibDateISO, wibDayStart, wibDayEnd, addDaysISO) lengkap dengan tes batas hari yang tidak bergantung zona waktu mesin.' },
      ],
    },
    {
      version: '1.14.1',
      date: '2026-11-22',
      changes: [
        { type: 'fix', text: 'Backoffice: waktu di halaman server (detail user, daftar user, dan lainnya) tampil 7 jam lebih awal dari riwayat makanan (mis. 13.16 padahal 20.16 WIB) karena server berjalan di UTC. Semua format tanggal dan jam backoffice kini dikunci ke WIB (Asia/Jakarta) sehingga konsisten di server maupun browser.' },
      ],
    },
    {
      version: '1.14.0',
      date: '2026-11-22',
      note: 'Jalankan sql/023_user_devices.sql sebelum deploy (staging dulu, lalu production). Tanpa migrasi, pendaftaran push tetap jalan tapi pengelompokan perangkat tidak aktif. Perangkat baru terisi setelah user memperbarui app mobile ke 1.2.1 atau lebih baru.',
      changes: [
        { type: 'feat', text: 'Detail User › Perangkat kini satu kartu per perangkat fisik (bukan satu baris per token push): versi app terbaru, status push, bahasa, pertama/terakhir terlihat, dan jumlah token. Update app tidak membuat perangkat baru. Perangkat lama tanpa ID tidak ditampilkan (kartu muncul setelah user memperbarui app); query user hanya memuat token push aktif sehingga lebih ringan.' },
        { type: 'improve', text: 'ID perangkat di detail user disensor secara default dengan tombol tampilkan/sembunyikan satu klik. Daftar Manajemen User dibuat lebih ringan: kolom Email, Last Login, Platform, dan Bahasa dipindah ke halaman Detail; Aktif Terakhir dihitung dari satu query ringkas per sumber tanpa memuat daftar perangkat. Teks penjelasan panjang di kartu perangkat dan banner "wajib konfirmasi password admin" di tab Konfigurasi akun user dihapus.' },
        { type: 'improve', text: 'Pendaftaran push token: bila app mengirim ID perangkat (header X-Device-Id), token itu ditautkan ke perangkatnya dan token aktif lain milik perangkat yang sama otomatis dinonaktifkan (token lama dari install ulang, rotasi, atau pindah Expo ke FCM), sehingga tidak ada notifikasi ganda. Tabel baru user_devices, kolom baru push_tokens.device_id.' },
        { type: 'chore', text: 'CORS: header X-Device-Id diizinkan di semua /api/*.' },
      ],
    },
    {
      version: '1.13.0',
      date: '2026-11-22',
      note: 'Jalankan sql/022_meals_scanned_at.sql SEBELUM deploy (staging dulu, lalu production). Kode baru membaca kolom scanned_at di setiap query meals, jadi deploy tanpa migrasi membuat API riwayat error. Butuh juga sql/021 dari 1.12.0 bila belum.',
      changes: [
        { type: 'feat', text: 'Ubah tanggal & jam makan dari app mobile: PATCH /api/history?id= kini menerima { analysis?, loggedAt? } (minimal salah satu). loggedAt harus tanggal valid, tidak lebih dari 5 menit di depan, tidak lebih lama dari 7 hari ke belakang. Ditolak 409 { code: "DATE_LOCKED" } bila sudah lewat 24 jam sejak scan.' },
        { type: 'feat', text: 'Kolom baru meals.scanned_at (waktu scan asli, tidak pernah diubah) sebagai patokan 24 jam; data lama diisi dari logged_at. Simpan mundur (draft yang disimpan belakangan) memakai loggedAt asli sebagai scanned_at. Semua respons meal kini memuat scannedAt. Mobile butuh ini untuk menampilkan tombol Ubah tanggal.' },
      ],
    },
    {
      version: '1.12.0',
      date: '2026-11-22',
      note: 'Jalankan sql/021_user_app_clients.sql sebelum deploy. Tanpa migrasi, info versi app tidak tampil tapi halaman user tetap normal. Data versi mulai terisi setelah user memperbarui app mobile ke 1.2.1 atau lebih baru.',
      changes: [
        { type: 'feat', text: 'Versi app mobile yang dipakai user kini tercatat presisi: app mengirim header X-App-Version / X-App-Platform / X-App-Build di setiap request dan heartbeat baru POST /api/auth?action=ping saat app dibuka. Disimpan di tabel user_app_clients (satu baris per user, platform, dan versi; tulis ke DB maksimal sekali per 5 menit per baris). Request tanpa header (app lama, web, Telegram) tidak dicatat.' },
        { type: 'feat', text: 'Detail User › Perangkat & Aktivitas: baris baru Versi app (platform, versi, build, waktu terakhir terlihat) dan daftar versi app yang pernah dipakai bila user sudah pernah memperbarui app.' },
        { type: 'improve', text: 'Manajemen User: kolom Platform menampilkan versi app terakhir (mis. Android FCM v1.2.1), dan Aktif Terakhir kini ikut menghitung kapan app dibuka, tidak lagi hanya login, catat makanan, atau registrasi token push.' },
        { type: 'fix', text: 'Manajemen User tidak lagi sesekali menampilkan "Application error" saat dibuka lewat navigasi menu (butuh refresh): query pemakaian harian kini satu query untuk seluruh halaman (sebelumnya sampai 50 query paralel per render yang membuat respons lambat/terputus), dan halaman admin punya batas error yang mencoba memuat ulang otomatis serta menampilkan tombol Coba lagi alih-alih layar putih.' },
        { type: 'chore', text: 'CORS: header X-App-Version, X-App-Platform, dan X-App-Build diizinkan di semua /api/*.' },
      ],
    },
    {
      version: '1.11.0',
      date: '2026-11-17',
      changes: [
        { type: 'feat', text: 'Manajemen User: kolom baru Platform (Android FCM / Android Expo / iOS, dari push token aktif; fallback ke riwayat makanan), Bahasa app, dan Aktif Terakhir (login, catat makanan, atau token push terdaftar). Berlaku juga di tampilan kartu mobile.' },
        { type: 'feat', text: 'Detail User: kartu baru Perangkat & Aktivitas berisi aktivitas terakhir, platform, dan daftar perangkat terdaftar (jalur push, bahasa, status aktif, waktu terdaftar/terakhir terlihat). Versi app persis belum tersedia — butuh pembaruan app mobile.' },
      ],
    },
    {
      version: '1.10.0',
      date: '2026-11-12',
      note: 'Jalankan sql/019_notification_inbox.sql dan sql/020_push_token_provider.sql sebelum deploy; isi env FCM_SERVICE_ACCOUNT_JSON (service account Firebase) agar push FCM langsung jalan. Jika cron dijalankan lewat cron-job.org, tambahkan juga /api/cron/prune-notifications (harian).',
      changes: [
        { type: 'feat', text: 'Inbox notifikasi per user: setiap blast Push kini tersimpan ke inbox di server untuk semua target aktif (termasuk yang belum punya push token atau mematikan push). Status dibaca tersimpan di server. API baru: GET/POST /api/notifications (daftar + cursor, detail, unread_count, read, read_all, whitelist). Notifikasi lebih dari 90 hari tidak tampil dan dihapus cron prune-notifications.' },
        { type: 'feat', text: 'Blast Push v2: konten dwibahasa (ID wajib, EN opsional; user EN menerima versi ID bila EN kosong), gambar besar untuk banner push, ikon khusus (default logo Gizku), tujuan saat diketuk (detail notifikasi / halaman di app / tautan web di webview), dan mode kirim "Banner push + halaman Notifikasi" atau "Halaman Notifikasi saja (senyap)".' },
        { type: 'feat', text: 'Backoffice: menu baru Blast Notifikasi › Whitelist Domain. Tautan web di blast hanya boleh ke domain di daftar (gizku.com + subdomain default, tidak bisa dihapus); divalidasi langsung di form, di server saat dibuat, dan lagi saat cron mengirim blast terjadwal (dibatalkan dengan alasan bila domain sudah dihapus).' },
        { type: 'improve', text: 'Form Buat Blast: tab bahasa, pratinjau banner Android + baris halaman Notifikasi dengan toggle ID/EN, estimasi dipecah "Masuk halaman Notifikasi" dan "Dapat banner push". User tanpa push token tidak lagi dihitung gagal (status penerima baru "Hanya inbox") dan masuk hitungan Terkirim.' },
        { type: 'improve', text: 'Push dikirim sesuai bahasa app di perangkat: push_tokens.language diisi saat register dan diperbarui lewat POST /api/push?action=language. Payload push kini membawa notificationId, linkType, dan linkValue. Mobile lama tanpa update tetap aman (field baru opsional).' },
        { type: 'improve', text: 'Aplikasi web: tombol kamera di bottom nav kini tampil "floating" dengan lekukan (notch) melengkung di garis atas bar dan bayangan hijau yang lebih tegas, sama seperti aplikasi mobile.' },
        { type: 'feat', text: 'Push Android lewat FCM langsung (gambar besar di banner): app Android baru mendaftarkan token FCM (push_tokens.provider) dan dikirimi lewat FCM HTTP v1 dengan notification.image; token Expo lama otomatis dinonaktifkan saat token FCM terdaftar. App lama tetap menerima lewat Expo tanpa gambar besar. iOS tetap lewat Expo. Butuh env FCM_SERVICE_ACCOUNT_JSON.' },
        { type: 'feat', text: 'Backoffice › Pengaturan › Push Notification: toggle "Jalur Expo untuk Android" (matikan setelah semua app Android migrasi ke FCM) beserta jumlah token aktif per jalur.' },
        { type: 'improve', text: 'Gambar banner push otomatis di-crop 2:1 dan dikompres ke di bawah 1 MB di browser sebelum upload (FCM membuang gambar notifikasi yang lebih besar). Form menampilkan ukuran gambar, memblokir kirim jika gambar bawaan Duplikat > 1 MB, API menolak gambar > 1 MB, dan detail batch menampilkan gambar banner.' },
        { type: 'improve', text: 'read_count blast naik saat user membaca di halaman Notifikasi app (sekali per user), menggantikan ack read.' },
      ],
    },
    {
      version: '1.9.1',
      date: '2026-11-12',
      changes: [
        { type: 'improve', text: 'Landing page: judul utama (hero) di layar HP diperkecil dari 36px ke 30px agar lebih proporsional; tablet dan desktop tidak berubah.' },
      ],
    },
    {
      version: '1.9.0',
      date: '2026-11-12',
      changes: [
        { type: 'feat', text: 'Daftar akun dan ganti email menolak alamat email palsu/sementara: domain contoh (example.com/.net/.org, test.com, testing.com, email.com beserta subdomainnya), TLD cadangan (.test, .example, .invalid, .localhost, .local), dan ±120 ribu penyedia email sekali pakai (mailinator, yopmail, 10minutemail, …). Akun lama tidak diubah.' },
        { type: 'improve', text: 'POST /api/auth?action=register dan /api/user?action=update_email mengembalikan `code: "email_not_allowed"` untuk email yang ditolak, sehingga pesan tampil sesuai bahasa. Aplikasi mobile tetap aman tanpa update: field `error` berisi pesan Bahasa Indonesia.' },
      ],
    },
    {
      version: '1.8.0',
      date: '2026-11-12',
      changes: [
        { type: 'feat', text: 'Backoffice: halaman baru Rilis & Fitur (menu Sistem) berisi daftar fitur dan release notes untuk Web dan Mobile App, lengkap dengan versi, status rilis, dan commit yang sedang ter-deploy.' },
        { type: 'chore', text: 'Aturan rilis: setiap merge ke main wajib memperbarui release notes + versi (CLAUDE.md, template PR, dan test konsistensi versi). package.json disinkronkan ke versi rilis (sebelumnya 1.2.0).' },
      ],
    },
    {
      version: '1.7.3',
      date: '2026-10-13',
      changes: [
        { type: 'fix', text: 'Riwayat makanan kini tercatat di tanggal foto diambil, bukan tanggal data berhasil disimpan. Sebelumnya draft yang dianalisa ulang di hari lain, atau simpan yang di-retry setelah upload gagal, masuk ke tanggal retry sehingga total kalori/nutrisi harian user keliru. POST /api/history menerima field opsional `loggedAt`.' },
        { type: 'improve', text: 'Pengaman duplikat simpan (hash gambar) tetap bekerja untuk retry/draft: dengan `loggedAt` mundur, pencocokan melebar dari 60 detik menjadi seluruh riwayat user untuk gambar yang sama.' },
        { type: 'feat', text: 'GET /api/history?action=list menerima `days` (jendela N hari terakhir sampai hari ini), dipakai mode "10 hari terakhir" di aplikasi mobile.' },
      ],
    },
    {
      version: '1.7.2',
      date: '2026-09-30',
      changes: [
        { type: 'fix', text: 'Email blast dibatasi maks. 10 request/detik ke Resend (sliding window); jika tetap 429, dicoba ulang otomatis hingga 3× (jeda 1s/2s/4s). Kapasitas ±500 email per eksekusi.' },
        { type: 'feat', text: 'Duplikat Blast: tombol "Duplikat" di Riwayat & Detail Batch; penerima bisa semua, kecualikan yang gagal, atau hanya yang gagal. Tombol "Kirim Ulang yang Gagal (N)".' },
      ],
    },
    {
      version: '1.7.1',
      date: '2026-09-29',
      changes: [
        { type: 'improve', text: 'Pengirim email promosional kini Gizku Connect <connect@gizku.com>; link "hubungi kami" mengarah ke support@gizku.com.' },
        { type: 'feat', text: 'Email blast: gambar yang disisipkan bisa diberi URL tujuan.' },
        { type: 'feat', text: 'Telegram blast: bisa kirim gambar (maks. 10; 1 gambar sebagai foto, 2+ sebagai album, teks jadi caption hingga 1.024 karakter).' },
      ],
    },
    {
      version: '1.7.0',
      date: '2026-09-28',
      changes: [
        { type: 'feat', text: 'Landing page baru bergaya Nova (9 section) dengan Testimoni, FAQ (JSON-LD FAQPage), CTA & Download; SEO diatur dari backoffice.' },
        { type: 'feat', text: 'Landing Builder menggantikan /admin/landing: drag urutan, switch tampil, pratinjau desktop/mobile, alur Draf → Terbitkan, statistik otomatis, riwayat terbitan. Migrasi DB sql/018.' },
        { type: 'improve', text: 'Semua loading state memakai skeleton shimmer; sosial media di footer tampil sebagai logo.' },
        { type: 'chore', text: 'Dihapus: halaman /admin/footer, section blog_post, /api/admin/landing & /api/admin/footer.' },
      ],
    },
    {
      version: '1.6.0',
      date: '2026-08-06',
      changes: [
        { type: 'feat', text: 'Request Kenaikan Limit Analisa (tier, kode unik, bukti transfer, approve/reject) + ledger limit terpusat.' },
        { type: 'feat', text: 'Integrasi Telegram Bot (grammY): /start, /help, /today, /link; linking via OTP 6 digit.' },
        { type: 'feat', text: 'Notification Blast (Push & Telegram) dengan penjadwalan dan tracking per penerima.' },
        { type: 'feat', text: 'Legal Document Configuration & Footer CMS, halaman publik /legal/[slug].' },
        { type: 'feat', text: 'Dwibahasa Indonesia/English di seluruh halaman user-facing.' },
        { type: 'improve', text: 'Checkbox persetujuan Syarat & Ketentuan + Kebijakan Privasi wajib dicentang saat register.' },
        { type: 'chore', text: 'StagingBanner, cron prune-old-usage, ubah email, response API disederhanakan, cron dipindah ke cron-job.org.' },
      ],
    },
    {
      version: '1.5.1',
      date: '2026-05-22',
      changes: [{ type: 'fix', text: 'Label tombol CTA di hero landing selalu mengikuti konfigurasi CMS, tidak di-override status login.' }],
    },
    {
      version: '1.5.0',
      date: '2026-05-22',
      changes: [
        { type: 'feat', text: 'Reset password oleh admin + paksa ganti password di login berikutnya, dengan audit trail.' },
        { type: 'feat', text: 'Upload hero image drag-and-drop ke Supabase Storage.' },
        { type: 'feat', text: 'Landing page CMS (hero, how_it_works, features, stats, CTA) via backoffice.' },
        { type: 'improve', text: 'Komponen GizkuLogo terpusat dan backoffice responsif untuk mobile.' },
      ],
    },
    {
      version: '1.4.0',
      date: '2026-05-03',
      changes: [
        { type: 'improve', text: 'Rebrand NutriLog → Gizku (UI, metadata, dokumentasi) dan custom domain.' },
        { type: 'feat', text: 'Widget pengumuman rebrand yang bisa ditutup.' },
      ],
    },
    {
      version: '1.3.0',
      date: '2026-04-26',
      changes: [
        { type: 'feat', text: 'Validasi gambar non-makanan: AI menolak dengan 422 dan kuota tidak terpotong.' },
        { type: 'improve', text: 'Error handling AI (overloaded, rate limit, invalid key, timeout) dengan pesan ramah; validasi token saat app load dan auto-logout global saat 401.' },
      ],
    },
    {
      version: '1.2.0',
      date: '2026-04-18',
      changes: [
        { type: 'chore', text: 'Vercel Analytics.' },
        { type: 'improve', text: 'Auto-logout maintenance dan banner di login.' },
      ],
    },
    { version: '1.1.0', date: '2026-04-17', changes: [{ type: 'chore', text: 'Migrasi data dari Supabase KV Store ke PostgreSQL.' }] },
    {
      version: '1.0.0',
      date: '2026-04-10',
      changes: [{ type: 'feat', text: 'Rilis awal (NutriLog): analisa foto, riwayat, autentikasi JWT, admin dashboard, dark/light mode, PWA-ready.' }],
    },
  ],
  mobile: [
    {
      version: '2.1.0',
      date: '2026-12-30',
      status: 'released',
      stores: { android: '2026-12-30' },
      note: 'Tayang di Google Play; belum di App Store. Termasuk isi 2.0.0.',
      changes: [
        { type: 'improve', text: 'Ganti password meminta password saat ini, dan ganti email meminta password akun. Butuh backend web ≥ 2.1.0.' },
        { type: 'fix', text: 'Draft foto sekarang terpisah per akun di HP yang sama.' },
        { type: 'improve', text: 'Layar Ubah Password punya link "Lupa password?" yang mengirim tautan reset ke email akun.' },
        { type: 'improve', text: 'Password baru minimal 8 karakter. Data penggunaan dikirim lewat server Gizku.' },
      ],
    },
    {
      version: '2.0.0',
      date: '2026-12-25',
      status: 'unreleased',
      note: 'Tidak dirilis sendiri: isinya ikut rilis di 2.1.0. Gizku 2.0. Butuh backend web ≥ 2.0.0 (jalankan sql/032 sampai sql/036 sebelum deploy web).',
      changes: [
        { type: 'feat', text: 'Detail notifikasi bisa menampilkan header, teks, gambar, dan tombol yang disusun dari backoffice, mengikuti bahasa app (butuh backend web ≥ 2.0.0).' },
        { type: 'feat', text: 'Tampilan baru di seluruh app, termasuk ikon dan layar pembuka.' },
        { type: 'fix', text: 'Detail Draft tidak lagi macet di layar memuat.' },
        { type: 'improve', text: 'Analisa dari Draft memakai layar yang sama dengan analisa foto baru.' },
        { type: 'improve', text: 'Kelima email memakai desain baru: kepala hijau, mengikuti bahasa user (Indonesia atau Inggris), punya versi teks biasa, dan email ganti alamat punya isi sendiri.' },
        { type: 'feat', text: 'Email blast disusun di editor blok layar penuh (header, teks, tombol, gambar; maksimal 5) dengan pratinjau Desktop dan HP. Blast lama tetap tampil seperti semula.' },
        { type: 'feat', text: 'User bisa dihentikan dari email blast lewat saklar di Detail user; email akun (verifikasi, reset password, Premium, balasan laporan) tetap terkirim.' },
        { type: 'feat', text: 'Isi halaman detail notifikasi push bisa disusun dari blok, Indonesia dan English, dengan tombol ke halaman app. App di bawah 2.0.0 tetap menampilkan judul dan pesan.' },
        { type: 'feat', text: 'Riwayat: kartu ring persen target, strip Senin sampai Minggu, dan 10 hari terakhir per tanggal.' },
        { type: 'feat', text: 'Layar menganalisa menampilkan persen, kalimat bergantian, dan tombol Batal; ada perayaan 7 hari berturut-turut.' },
        { type: 'feat', text: 'Foto yang ditandai bisa Foto ulang dan menimpa hasil lama (butuh backend web ≥ 2.0.0).' },
        { type: 'feat', text: 'Ganti email: email lama tetap aktif sampai email baru diverifikasi (butuh backend web ≥ 2.0.0).' },
        { type: 'improve', text: 'Kuota habis dibedakan dari AI sibuk; Progres, Premium, notifikasi, dan Pengaturan dirapikan.' },
      ],
    },
    {
      version: '1.5.0',
      date: '2026-12-24',
      status: 'released',
      stores: { android: '2026-12-24' },
      note: 'Tayang di Google Play; belum di App Store. Persiapan rilis iOS pertama. Hapus akun butuh backend web ≥ 1.27.0 (jalankan sql/029 sebelum deploy).',
      changes: [
        { type: 'fix', text: 'Jumlah notifikasi di ikon lonceng kini diperbarui setiap kembali ke Riwayat atau Progres, tidak lagi kadang hilang.' },
        { type: 'feat', text: 'Gizku memberi tahu saat ada versi baru. Untuk versi yang sudah tidak bisa dipakai, app meminta update dulu (butuh backend web ≥ 1.29.0).' },
        { type: 'feat', text: 'Hapus akun dari menu Pengaturan, dengan konfirmasi password.' },
        { type: 'fix', text: 'Lupa password kini mengirim tautan ke email akun, tidak lagi langsung mengganti password dari username saja (butuh backend web ≥ 1.28.0).' },
        { type: 'feat', text: 'iOS: layar izin sebelum foto makanan pertama kali dikirim ke AI (Anthropic).' },
        { type: 'improve', text: 'iOS: fitur Premium tetap tampil dengan label "Segera hadir" selama penjualan iOS belum dibuka, tanpa harga dan tombol beli.' },
        { type: 'chore', text: 'iOS dibangun untuk iPhone saja.' },
        { type: 'improve', text: 'iOS: pengajuan Tambah limit tidak tersedia. Riwayat penggunaan tetap ada.' },
        { type: 'fix', text: 'iOS: app bisa dibangun dengan Xcode 27 dan tidak berhenti di layar pembuka pada iOS 27.' },
      ],
    },
    {
      version: '1.4.0',
      date: '2026-12-17',
      status: 'released',
      stores: { android: '2026-12-17' },
      note: 'Butuh backend web ≥ 1.25.0 (jalankan sql/025, sql/027, dan sql/028 sebelum deploy). Di backend lama tab Progres tetap tampil; Harian hanya menampilkan hari ini, Mingguan dan Bulanan menampilkan "belum tersedia"; app tetap berjalan normal.',
      changes: [
        { type: 'feat', text: 'Paket Trial: kalau backoffice membuka paket persetujuan, sheet Premium menampilkan "Trial gratis" dan Pilih paket menampilkan kartu Trial (Perlu persetujuan / Menunggu / Bisa minta lagi / Sudah dipakai). Minta paket Trial tanpa pembayaran; setelah disetujui muncul sheet "Premium aktif", badge Premium, dan "Paket Trial" di Pengaturan, Profil, dan Status Premium.' },
        { type: 'feat', text: 'Sheet feedback paket Trial (rating 1–5, komentar opsional) di hari ke-3 dan 2 hari sebelum paket berakhir, plus tombol Beri masukan di Status Premium.' },
        { type: 'improve', text: 'Teks dan angka nutrisi lebih mudah dibaca; tombol kecil lebih mudah ditekan.' },
        { type: 'improve', text: 'Progres, Pilih paket, dan Status Premium menampilkan pemuatan dan tombol Coba lagi saat koneksi bermasalah.' },
        { type: 'improve', text: 'Teks Premium lebih jelas: "Segera" untuk yang belum tersedia, resep & tips jadi catatan di bawah daftar manfaat, tombol "Lanjut ke pembayaran", dan tautan "Laporkan kendala". Status menunggu memakai warna netral.' },
        { type: 'fix', text: 'Tombol Beri masukan di Status Premium paket Trial membuka form masukan.' },
        { type: 'feat', text: 'Tab Progres di navigasi bawah (Riwayat · Progres, kamera di samping) dengan badge "Baru" sampai dibuka pertama kali. Tiga tab dengan pola yang sama: grafik di atas, ringkasan 2 angka, lalu detail periode yang dipilih (ketuk batang atau tile).' },
        { type: 'feat', text: 'Harian: hari ini gratis; Premium melihat 6 hari terakhir (hari ini + 5 hari sebelumnya) dengan rata-rata 5 hari lalu dan hari sesuai target. Mingguan (Premium): total kalori 4 minggu terakhir, Senin–Minggu. Bulanan (Premium): pencapaian % target tiap bulan Januari–Desember tahun berjalan plus kalender asupan.' },
        { type: 'feat', text: 'Rata-rata kalori terbakar kini satu baris di kartu progres harian (AKG Kemenkes 2019, dari gender dan tanggal lahir); kartu Per waktu makan diganti tombol ke Riwayat. Angka besar diringkas di grafik (14,4rb / 1,3jt), dan angka yang jauh di atas biasanya ditandai ⚠ dengan penjelasan di tooltip.' },
        { type: 'feat', text: 'Atur target harian: kalori (stepper, pilihan cepat, acuan rata-rata terbakar) untuk semua user, dan target protein/karbo/lemak untuk Premium. Target mingguan dan bulanan mengikuti.' },
        { type: 'feat', text: 'Info "Gizku Premium segera hadir" dengan pilihan "Ingatkan saya saat tersedia". Saat pembelian dibuka dari backoffice, info ini berubah jadi ajakan melihat paket.' },
        { type: 'feat', text: 'Langganan Premium: pilih paket 1 / 3 / 12 bulan, ringkasan pembayaran, bayar lewat halaman penyedia pembayaran di dalam app, lalu lihat hasilnya (berhasil, menunggu dengan hitung mundur, atau gagal). Status Premium menampilkan sisa hari dan riwayat pembayaran; badge Premium muncul di Pengaturan dan Profil. Sekali bayar, tanpa perpanjangan otomatis. Dibuka per platform dari backoffice, jadi tanpa rilis app baru saat penyedia pembayaran tersambung.' },
        { type: 'improve', text: 'Ikon baru khas Gizku (gaya solid) di seluruh aplikasi, dengan warna makro yang seragam untuk kalori, protein, karbo, dan lemak.' },
        { type: 'improve', text: 'Navigasi bawah baru: melayang, pil putih solid berisi Riwayat dan Progres, tombol kamera lebih besar di sampingnya. Saat pindah tab, header dan navigasi tetap diam, hanya isi halaman yang berganti, dan halaman tidak dimuat ulang dari awal. Tab aktif ditandai pil hijau muda; badge "Baru" di Progres dan angka notifikasi (maks 99+) memakai satu gaya.' },
        { type: 'improve', text: 'Animasi loading baru: spinner cincin G di tombol dan halaman, loader saat membuka app, skeleton lebih lembut. Semua animasi berhenti bila "Kurangi gerakan" aktif.' },
        { type: 'improve', text: 'Loading yang lebih dari 10 detik dihentikan dengan pesan "Prosesnya lebih lama dari biasanya."; saat memuat Riwayat, detail makanan, Limit, dan status Telegram ada tombol "Coba lagi" langsung di pesannya. Analisa foto tidak ikut dibatasi, unggah foto diberi waktu 30 detik.' },
        { type: 'improve', text: 'Pengaturan jadi halaman mandiri dengan tombol kembali (gear di header). Kartu limit disederhanakan: pemakaian hari ini, bar, sisa analisa, dan tombol Ajukan Penambahan dengan tombol ikon Riwayat Limit. Telegram, password, dan masukan digabung satu grup; Profil (email, gender, tanggal lahir) punya halaman sendiri dengan shimmer saat memuat.' },
      ],
    },
    {
      version: '1.3.0',
      date: '2026-12-05',
      status: 'released',
      note: 'Butuh backend web ≥ 1.22.0 + sql/026 untuk pencatatan log ulasan Google Play (tanpa itu app tetap berjalan, hanya event tidak tersimpan). Tidak ada perubahan API lain. Rilis ini sengaja hanya berisi in-app review; Progres menyusul di 1.4.0.',
      changes: [
        { type: 'feat', text: 'Ulasan Google Play (in-app review): setelah user menekan Selesai pada hasil analisa yang tersimpan dan tidak dikoreksi atau diedit, app menawarkan kartu ulasan bawaan Google Play tanpa keluar dari app. Hanya Android build production; syarat minimal 3 analisa tersimpan, 2 hari sejak analisa pertama, jeda 90 hari, maksimal 3 percobaan, sekali per sesi. Kartu hanya bisa dilihat dari build yang dipasang lewat Google Play. Event requested/completed/error/skipped dicatat ke backend (butuh backend web ≥ 1.22.0 + sql/026) dan GA4. Menambah modul native expo-store-review, jadi butuh build native baru.' },
      ],
    },
    {
      version: '1.2.1',
      date: '2026-11-22',
      status: 'released',
      note: 'Dirilis ke Google Play. Versi app terkirim ke backoffice butuh backend web ≥ 1.12.0 (sql/021), ubah tanggal makan butuh backend web ≥ 1.13.0 (sql/022), pengelompokan perangkat butuh backend web ≥ 1.14.0 (sql/023). Di backend lama app tetap berjalan normal, fitur terkait saja yang tidak muncul.',
      changes: [
        { type: 'feat', text: 'Ubah menu & kalori dari Riwayat: detail catatan kini punya tombol Ubah menu (nama, porsi, kalori, protein, karbo, lemak, tambah/hapus menu) dengan total kalori yang dihitung ulang dan selisihnya terhadap hasil AI. Bisa kapan saja, tanpa batas waktu.' },
        { type: 'feat', text: 'Layar Ubah menu baru menggantikan editor manual di layar hasil analisa: kartu per menu yang bisa dibuka, penanda menu yang sudah diubah, Kembalikan ke hasil AI, validasi nama menu, dan konfirmasi sebelum membuang perubahan.' },
        { type: 'improve', text: 'Layar hasil analisa dirombak: tanggal & jam makan, total kalori dengan skor gizi, bar asal kalori (protein/karbo/lemak), daftar menu yang bisa diketuk untuk diubah, dan koreksi dengan AI lewat lembar bawah. Notifikasi simpan/gagal kini lewat toast singkat, angka mengikuti pemisah desimal bahasa (20,9 g / 20.9 g).' },
        { type: 'improve', text: 'Warna teks bahaya dan toast error dibuat lebih kontras (lolos 4.5:1), area ketuk minimal 44 px di layar baru.' },
        { type: 'feat', text: 'Versi app, platform, dan waktu terakhir terlihat dikirim ke backend (header X-App-Version / X-App-Platform / X-App-Build dan heartbeat saat app dibuka) supaya tampil presisi di backoffice. Butuh backend web ≥ 1.12.0.' },
        { type: 'feat', text: 'ID instalasi acak (disimpan aman di perangkat, bukan pengenal hardware) dikirim di header X-Device-Id supaya backoffice menampilkan satu kartu per perangkat dan menonaktifkan token push lama perangkat yang sama. Install ulang di Android membuat ID baru. Butuh backend web ≥ 1.14.0.' },
        { type: 'feat', text: 'Ubah tanggal & jam makan dari detail Riwayat atau layar hasil analisa: pilih hari ini sampai 6 hari lalu plus jam makan, hanya dalam 24 jam setelah scan (setelahnya muncul toast penjelasan). Tidak bisa memilih waktu di masa depan. Butuh backend web ≥ 1.13.0; di backend lama tombolnya tidak muncul.' },
        { type: 'chore', text: 'Android: fitur layar portrait dideklarasikan opsional di manifest sehingga Play Console tidak lagi membatasi perangkat yang bisa memasang (tablet, desktop, Android XR). App tetap dikunci portrait.' },
        { type: 'fix', text: 'Hasil analisa tidak lagi hilang saat gagal tersimpan ke Riwayat (foto/thumbnail atau request simpan gagal): otomatis disimpan sebagai Draft beserta hasil analisanya, dan dari detail Draft bisa langsung Simpan ke Riwayat tanpa analisa ulang (kuota harian tidak terpakai lagi). Berhasil di-retry dari layar hasil → draft otomatis dihapus.' },
        { type: 'fix', text: 'Menekan Kembali/X saat layar analisa dalam kondisi error, atau analisa yang gagal setelah layar ditutup, kini menyimpan foto sebagai Draft alih-alih membuangnya.' },
      ],
    },
    {
      version: '1.2.0',
      date: '2026-11-17',
      status: 'released',
      note: 'Gabungan perubahan di main sejak v1.1.0. Diajukan ke Google Play (Android) pada 2026-11-17. Butuh backend web ≥ 1.10.0.',
      changes: [
        { type: 'feat', text: 'Halaman Notifikasi (ikon lonceng di header Riwayat): inbox blast dari Gizku dengan badge belum dibaca, grup tanggal, filter, swipe tandai dibaca/belum dibaca, Baca semua + Urungkan, dan banner saat push dimatikan. Ketuk notifikasi (juga dari banner push) menandai dibaca dan membuka tujuannya: detail, halaman di app, atau tautan web di webview dalam app. Butuh backend web ≥ 1.10.0.' },
        { type: 'feat', text: 'Android: push kini lewat token FCM native sehingga gambar besar di banner blast tampil, dengan channel notifikasi baru (importance tinggi) agar banner muncul sebagai pop-up. Token Expo lama diganti otomatis saat app dibuka pertama kali setelah update. Butuh backend web ≥ 1.10.0 dan env FCM_SERVICE_ACCOUNT_JSON.' },
        { type: 'improve', text: 'Push mengikuti bahasa app (ID/EN) dan warna ikon notifikasi Android disesuaikan ke hijau Gizku baru. Butuh backend web ≥ 1.10.0.' },
        { type: 'feat', text: 'Simpan sebagai Draft: foto yang gagal dianalisa karena koneksi atau server disimpan di perangkat (maks. 3, yang terlama diganti) dan bisa dianalisa ulang dari Riwayat, dengan tombol Analisa Sekarang / Hapus Draft.' },
        { type: 'feat', text: 'Sesi login habis saat memotret/menganalisa: foto otomatis disimpan sebagai draft (alasan "Sesi berakhir") dan menunggu setelah login ulang, tidak perlu foto ulang.' },
        { type: 'feat', text: 'Riwayat: filter Semua/Draft, section Draft, kalender pilih tanggal baru (OK/Clear/Batal), mode "10 Hari Terakhir", pagination ikon 10 per halaman. Butuh backend web ≥ 1.7.3.' },
        { type: 'improve', text: 'Pesan error analisa dibedakan: "Koneksi terputus" (ikon wifi-off) vs "Server sedang sibuk", dwibahasa.' },
        { type: 'fix', text: 'Tanggal riwayat mengikuti waktu foto diambil, bukan waktu simpan: draft yang dianalisa ulang di hari lain atau simpan yang di-retry setelah upload gagal tidak lagi salah hari. Butuh backend web ≥ 1.7.3.' },
        { type: 'fix', text: 'Baris filter Riwayat tidak lagi turun ke baris baru pada label "Hari ini" bahasa Indonesia.' },
        { type: 'fix', text: 'Password tetap terlihat setelah toggle sembunyikan di Android.' },
        { type: 'fix', text: 'Hapus izin READ_MEDIA_IMAGES agar lolos kebijakan photo picker Google Play; aktifkan R8/ProGuard untuk app optimization Play Console.' },
        { type: 'improve', text: 'Logo Gizku baru (progress ring + macro pie).' },
        { type: 'chore', text: 'Google Analytics 4 via Measurement Protocol dengan parameter platform (android/ios).' },
      ],
    },
    {
      version: '1.1.0',
      date: '2026-08-06',
      status: 'released',
      changes: [
        { type: 'improve', text: 'Checkbox persetujuan Syarat & Ketentuan + Kebijakan Privasi wajib dicentang saat registrasi, dengan tautan ke halaman legal.' },
        { type: 'feat', text: 'Request Kenaikan Limit Analisa: ajukan kuota via transfer bank manual, lihat status & ledger dari Pengaturan.' },
        { type: 'feat', text: 'Konfigurasi koneksi Telegram dari Pengaturan (link/unlink via kode OTP).' },
        { type: 'feat', text: 'Push notification: registrasi token otomatis saat login, terima & ack blast dari admin.' },
        { type: 'feat', text: 'Dwibahasa (Indonesia/English) di seluruh UI, hasil analisa AI, dan konten legal.' },
        { type: 'feat', text: 'Halaman dokumen legal dwibahasa (/legal/[slug]) dan layar Tentang Aplikasi dari konten backoffice.' },
      ],
    },
    {
      version: '1.0.0',
      date: '2026-07-03',
      status: 'released',
      note: 'Tanggal = commit awal repo gizku-mobile; tanggal rilis store tidak tercatat di repo.',
      changes: [
        { type: 'feat', text: 'Aplikasi native iOS & Android (React Native + Expo): login/registrasi, scan makanan via kamera/galeri, hasil analisa AI dengan edit/koreksi, auto-save ke riwayat.' },
        { type: 'feat', text: 'Riwayat dengan filter tanggal, pagination, dan pembeda sumber (app/web/Telegram); halaman Pengaturan, ubah password & email, maintenance mode.' },
        { type: 'improve', text: 'Gizku Design System; perbaikan bug filter tanggal riwayat (UTC vs hari lokal).' },
      ],
    },
  ],
}

export function latestRelease(platform: Platform): Release {
  return RELEASES[platform][0]
}

/** Versi mobile >= UPDATE_MIN_VERSION yang sudah tayang di store platform itu, urut lama ke baru. */
export function storeVersions(platform: StorePlatform, releases: Release[] = RELEASES.mobile): string[] {
  return releases
    .filter(r => r.stores?.[platform] && compareSemver(r.version, UPDATE_MIN_VERSION) >= 0)
    .map(r => r.version)
    .sort(compareSemver)
}
