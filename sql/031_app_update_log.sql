-- Migration 031: riwayat perubahan pengaturan force / soft update app mobile (/admin/app-update)
-- Jalankan sekali di database SEBELUM deploy (staging dulu, lalu production). Idempoten: aman dijalankan dua kali.
-- Pengaturannya sendiri ada di admin_config (key app_update_config), tidak perlu migrasi.

CREATE TABLE IF NOT EXISTS app_update_log (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform   TEXT NOT NULL,           -- 'android' | 'ios'
  changes    JSONB NOT NULL,          -- [{ "field": "update", "from": "...", "to": "..." }]
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_app_update_log_created ON app_update_log (created_at DESC);

-- Production: beri hak baca ke role SQL gateway.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sqlgw_ro') THEN
    GRANT SELECT ON app_update_log TO sqlgw_ro;
  END IF;
END $$;
