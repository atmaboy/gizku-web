-- Migration 032: foto ulang menimpa hasil lama (Gizku 2.0)
-- Jalankan sekali di database SEBELUM deploy (staging dulu, lalu production). Idempoten: aman dijalankan dua kali.

ALTER TABLE meals ADD COLUMN IF NOT EXISTS replaced_by UUID REFERENCES meals(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_meals_replaced_by ON meals (replaced_by);
