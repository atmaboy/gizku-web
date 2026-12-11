-- DB analytics (pg-analytics), jalankan SEKALI sebagai pemilik schema (role analytics).
-- Bukan migrasi DB production: freeze migrasi gizku tidak berlaku di sini.

-- Salinan mentah user_app_clients dari production (diisi ulang tiap refresh, seperti stage.* lain).
create table if not exists stage.app_clients (
  user_id      uuid        not null,
  platform     text        not null,
  app_version  text        not null,
  first_seen_at timestamptz not null,
  last_seen_at  timestamptz not null
);

-- Absen harian per (user, hari WIB, platform, versi). Menumpuk, tidak pernah dikosongkan:
-- user_app_clients hanya menyimpan "terakhir terlihat", jadi riwayat per versi hanya ada di sini.
create table if not exists core.activity_client (
  user_id     uuid not null,
  day         date not null,
  platform    text not null,  -- android | ios | telegram | web
  app_version text not null,  -- semver app; '< 1.2.1' = app lama tanpa laporan versi; '-' = telegram/web
  source      text not null,  -- app_seen | meal
  primary key (user_id, day, platform, app_version)
);
create index if not exists idx_activity_client_day on core.activity_client (day);
