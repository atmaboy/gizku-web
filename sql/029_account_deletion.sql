-- Migration 029: hapus akun atas permintaan user (App Store 5.1.1(v), Google Play account deletion)
-- Jalankan sekali di database SEBELUM deploy (staging dulu, lalu production). Idempoten: aman dijalankan dua kali.
--
-- Baris users tidak dihapus: data pribadinya dikosongkan dan deleted_at diisi (lib/accountDeletion.server.ts),
-- supaya catatan pembayaran tetap tersimpan dan backoffice bisa menandai "minta hapus".

ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Production: role baca-saja SQL gateway memakai hak per kolom di users.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sqlgw_ro') THEN
    GRANT SELECT (deleted_at) ON users TO sqlgw_ro;
  END IF;
END $$;
