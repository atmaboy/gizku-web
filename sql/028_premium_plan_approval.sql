-- Migration 028: paket Premium dengan persetujuan admin (Trial) + feedback paket
-- Jalankan sekali di database SEBELUM deploy (staging dulu, lalu production). Idempoten: aman dijalankan dua kali.
--
-- Pesanan paket persetujuan memakai premium_orders yang sama (provider='approval', total_idr=0, status 'requested' -> 'paid' | 'declined').
-- Feedback paket disimpan di tabel reports (kind='plan_feedback') supaya muncul di Laporan & Helpdesk.
-- Tanpa kolom baru di users: sumber Premium dibaca dari pesanan 'paid' terakhir yang masih berlaku.

DO $$
DECLARE c text;
BEGIN
  -- nama constraint status bisa berbeda per database; cari lalu ganti
  FOR c IN SELECT conname FROM pg_constraint WHERE conrelid = 'premium_orders'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) ILIKE '%status%' LOOP
    EXECUTE format('ALTER TABLE premium_orders DROP CONSTRAINT %I', c);
  END LOOP;
END $$;
ALTER TABLE premium_orders ADD CONSTRAINT premium_orders_status_check
  CHECK (status IN ('pending','paid','failed','expired','cancelled','requested','declined'));
ALTER TABLE premium_orders ALTER COLUMN expires_at DROP NOT NULL;            -- 'requested' tidak punya batas bayar
ALTER TABLE premium_orders ADD COLUMN IF NOT EXISTS duration_days INTEGER;   -- paket hari (Trial); paket bulan tetap pakai months (Trial: months = 0)
ALTER TABLE premium_orders ADD COLUMN IF NOT EXISTS plan_kind TEXT NOT NULL DEFAULT 'paid' CHECK (plan_kind IN ('paid','approval'));
ALTER TABLE premium_orders ADD COLUMN IF NOT EXISTS source TEXT;             -- PremiumSource saat meminta: 'weekly' | 'monthly' | 'settings_card' | ...
ALTER TABLE premium_orders ADD COLUMN IF NOT EXISTS decided_at TIMESTAMPTZ;
ALTER TABLE premium_orders ADD COLUMN IF NOT EXISTS decided_by TEXT;         -- username admin
ALTER TABLE premium_orders ADD COLUMN IF NOT EXISTS feedback_mid_at TIMESTAMPTZ;
ALTER TABLE premium_orders ADD COLUMN IF NOT EXISTS feedback_end_at TIMESTAMPTZ;
ALTER TABLE premium_orders ADD COLUMN IF NOT EXISTS welcome_seen_at TIMESTAMPTZ;   -- sheet "Premium aktif" sudah ditampilkan
CREATE UNIQUE INDEX IF NOT EXISTS uq_premium_orders_requested ON premium_orders (user_id, plan_key) WHERE status = 'requested';
CREATE INDEX IF NOT EXISTS idx_premium_orders_kind_status ON premium_orders (plan_kind, status, created_at DESC);

ALTER TABLE reports ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'report' CHECK (kind IN ('report','plan_feedback'));
ALTER TABLE reports ADD COLUMN IF NOT EXISTS rating SMALLINT CHECK (rating BETWEEN 1 AND 5);
ALTER TABLE reports ADD COLUMN IF NOT EXISTS meta JSONB;   -- { orderId, planKey, planName, stage: 'mid'|'end'|'manual', periodStart, periodEnd, days }
CREATE INDEX IF NOT EXISTS idx_reports_kind ON reports (kind) WHERE kind <> 'report';

-- Event baru di catatan minat Premium: user meminta paket persetujuan
DO $$
DECLARE c text;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint WHERE conrelid = 'premium_interest_events'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) ILIKE '%event%' LOOP
    EXECUTE format('ALTER TABLE premium_interest_events DROP CONSTRAINT %I', c);
  END LOOP;
END $$;
ALTER TABLE premium_interest_events ADD CONSTRAINT premium_interest_events_event_check
  CHECK (event IN ('cta_click','remind_yes','remind_no','macro_tab_locked','plan_request'));
