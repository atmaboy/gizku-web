-- DB analytics: tambahkan ke ETL harian (01:00 WIB), SETELAH stage.meals diisi ulang.
-- Langkah 1 (di sisi ekstrak dari production, sama seperti stage lain):
--   truncate stage.app_clients;
--   insert into stage.app_clients
--     select user_id, platform, app_version, first_seen_at, last_seen_at from public.user_app_clients;
-- Langkah 2 (di DB analytics), idempoten, aman dijalankan ulang:

-- a) App mobile 1.2.1+: hari terakhir & pertama terlihat per (user, platform, versi).
--    ETL harian 01:00 menangkap hari kemarin sebelum last_seen tertimpa hari berikutnya.
insert into core.activity_client (user_id, day, platform, app_version, source)
select user_id, (last_seen_at at time zone 'Asia/Jakarta')::date, platform, app_version, 'app_seen'
from stage.app_clients
union
select user_id, (first_seen_at at time zone 'Asia/Jakarta')::date, platform, app_version, 'app_seen'
from stage.app_clients
on conflict do nothing;

-- b) Telegram / web: hari mencatat makanan.
insert into core.activity_client (user_id, day, platform, app_version, source)
select distinct user_id, (logged_at at time zone 'Asia/Jakarta')::date, source, '-', 'meal'
from stage.meals
where source in ('telegram', 'web') and user_id is not null
on conflict do nothing;

-- c) App lama (< 1.2.1): makanan dari app tanpa laporan versi di sekitar waktu itu.
insert into core.activity_client (user_id, day, platform, app_version, source)
select distinct m.user_id, (m.logged_at at time zone 'Asia/Jakarta')::date,
       replace(m.source, 'app-', ''), '< 1.2.1', 'meal'
from stage.meals m
where m.source in ('app-android', 'app-ios') and m.user_id is not null
  and not exists (
    select 1 from stage.app_clients c
    where c.user_id = m.user_id
      and c.platform = replace(m.source, 'app-', '')
      and m.logged_at between c.first_seen_at - interval '10 minutes' and c.last_seen_at + interval '10 minutes'
  )
on conflict do nothing;
