-- Isi email blast dari editor blok. Null = blast lama atau channel lain.
alter table notification_blasts add column if not exists email_blocks jsonb;
