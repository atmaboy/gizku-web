-- Isi halaman detail notifikasi dari editor blok. Null = tampil judul dan pesan seperti sebelumnya.
alter table notification_blasts add column if not exists detail_blocks jsonb;
