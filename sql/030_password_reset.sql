-- Migration 030: reset password lewat tautan email
-- Jalankan sekali di database SEBELUM deploy (staging dulu, lalu production). Idempoten: aman dijalankan dua kali.

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL,
  email       TEXT NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_token_hash ON password_reset_tokens (token_hash);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_created ON password_reset_tokens (user_id, created_at);

-- Production: role baca-saja SQL gateway tidak boleh melihat token_hash.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sqlgw_ro') THEN
    GRANT SELECT (id, user_id, email, expires_at, consumed_at, created_at) ON password_reset_tokens TO sqlgw_ro;
  END IF;
END $$;
