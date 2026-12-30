-- Device dan browser untuk makanan yang disimpan lewat web (diisi dari User-Agent; hanya kategori, bukan teks mentah).
-- web_os: ios | android | desktop. web_browser: safari | chrome | firefox | edge | samsung | opera | inapp | other.
-- NULL = bukan dari web, atau disimpan sebelum kolom ini ada.
ALTER TABLE meals ADD COLUMN IF NOT EXISTS web_os TEXT;
ALTER TABLE meals ADD COLUMN IF NOT EXISTS web_browser TEXT;
