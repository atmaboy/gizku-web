-- Migration 026: log permintaan ulasan Google Play (in-app review) dari app mobile
-- Jalankan sekali di database (staging dulu, lalu production). PENGECUALIAN freeze migrasi SQL — disetujui pemilik produk.
--
-- App mobile 1.3.0+ mengirim event ke POST /api/app-events setiap kali gerbang in-app review dievaluasi:
--   requested  = requestReview() dipanggil (percobaan dicatat)
--   completed  = Promise selesai; duration_ms + likely_shown (perkiraan: kartu tampil bila >= 1500 ms)
--   error      = requestReview() gagal (Play Store tidak siap, dll.)
--   skipped    = gerbang tidak lolos; skip_reason: few_saved | too_soon | max_attempts | cooldown
-- Google tidak memberi tahu apakah kartu benar-benar tampil, jadi likely_shown hanya perkiraan.
-- Kode tetap jalan tanpa migrasi ini (endpoint tetap membalas ok, event tidak tersimpan).
-- Dibaca Metabase langsung / lewat export harian; jalankan "Sync database schema" di Metabase setelah migrasi.

CREATE TABLE IF NOT EXISTS review_prompt_log (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id    TEXT,
  platform     TEXT,
  app_version  TEXT,
  event        TEXT NOT NULL CHECK (event IN ('requested', 'completed', 'error', 'skipped')),
  attempt      INTEGER,
  duration_ms  INTEGER,
  likely_shown BOOLEAN,
  skip_reason  TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_review_prompt_log_created ON review_prompt_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_review_prompt_log_user_created ON review_prompt_log (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_review_prompt_log_event_created ON review_prompt_log (event, created_at DESC);
