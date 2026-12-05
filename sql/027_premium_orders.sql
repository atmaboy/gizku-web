-- Migration 027: pesanan Premium (langganan sekali bayar 1/3/12 bulan lewat Payment Gateway)
-- Jalankan sekali di database SEBELUM deploy (staging dulu, lalu production). Idempoten: aman dijalankan dua kali.
-- PERHATIAN freeze migrasi SQL (CLAUDE.md): migrasi ini butuh persetujuan pemilik produk dan harus dijalankan di
-- KEDUA database (Coolify dan Supabase lama) selama jendela rollback, supaya schema tetap sama.
--
-- Selama Payment Gateway belum terhubung, tabel ini tidak terisi (pembelian "Segera hadir" atau berhenti di
-- "Pembayaran belum tersedia" tanpa membuat pesanan). Kode web TIDAK crash tanpa migrasi ini selama pembelian
-- belum dibuka: hanya /api/premium?action=status|order|checkout dan webhook yang membaca tabel ini.
--
-- users.premium_until hanya berubah dari konfirmasi pembayaran yang diverifikasi server atau tombol
-- Beri/Cabut Premium di backoffice. Jangan simpan nomor kartu atau data sensitif PG di raw_last_event.

CREATE TABLE IF NOT EXISTS premium_orders (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_no        TEXT NOT NULL UNIQUE,                 -- 'GZ-261113-0042' (YYMMDD WIB + urut harian), tampil ke user
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_key        TEXT NOT NULL,                        -- 'm1' | 'm3' | 'm12'
  months          INTEGER NOT NULL,
  price_idr       INTEGER NOT NULL,                     -- snapshot saat pesanan dibuat
  fee_idr         INTEGER NOT NULL DEFAULT 0,
  total_idr       INTEGER NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','paid','failed','expired','cancelled')),
  failure_reason  TEXT,                                 -- 'declined' | 'expired' | 'cancelled_by_user' | 'provider_error' | teks PG
  provider        TEXT NOT NULL,                        -- 'placeholder' | 'url_template' | nama PG
  provider_ref    TEXT,                                 -- id transaksi di PG
  checkout_url    TEXT,
  method          TEXT,                                 -- 'QRIS' | 'VA BCA' | ... dari PG, untuk ditampilkan
  platform        TEXT,                                 -- 'android' | 'ios' | 'web'
  period_start    TIMESTAMPTZ,                          -- diisi saat paid
  period_end      TIMESTAMPTZ,
  expires_at      TIMESTAMPTZ NOT NULL,                 -- batas bayar = created_at + paymentTtlHours
  paid_at         TIMESTAMPTZ,
  raw_last_event  JSONB,                                -- payload webhook terakhir (tanpa data kartu)
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_premium_orders_user_created ON premium_orders (user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_premium_orders_provider_ref ON premium_orders (provider, provider_ref) WHERE provider_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_premium_orders_pending_exp ON premium_orders (expires_at) WHERE status = 'pending';
