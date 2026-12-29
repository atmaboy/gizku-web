-- Migration 033: ganti email yang aman (Gizku 2.0). Email lama tetap aktif sampai yang baru diverifikasi.
-- Jalankan sekali di database SEBELUM deploy (staging dulu, lalu production). Idempoten: aman dijalankan dua kali.

ALTER TABLE users ADD COLUMN IF NOT EXISTS pending_email TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS pending_email_at TIMESTAMPTZ;

-- Production: role baca-saja SQL gateway memakai hak per kolom pada users.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sqlgw_ro') THEN
    GRANT SELECT (pending_email, pending_email_at) ON users TO sqlgw_ro;
  END IF;
END $$;
