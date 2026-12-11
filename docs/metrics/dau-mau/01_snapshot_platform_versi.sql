-- DAU (hari ini, WIB) dan MAU (30 hari terakhir, termasuk hari ini) per platform × versi app.
-- Aktif = app mobile terlihat (heartbeat / request ber-header X-App-*, app 1.2.1+)
--         ATAU mencatat makanan (Telegram, web, dan app lama < 1.2.1 yang belum melapor versi).
-- Baris dengan versi '(semua)' = subtotal platform; platform '(semua)' = total unik semua kanal.
-- Satu user bisa muncul di dua versi bila update di tengah bulan; subtotal tetap menghitung user unik.
with p as (
  select (now() at time zone 'Asia/Jakarta')::date as today
),
ev as (
  -- App mobile yang melapor versi: satu baris per (user, platform, versi), hari terakhir terlihat.
  select c.user_id, c.platform, c.app_version as versi,
         (c.last_seen_at at time zone 'Asia/Jakarta')::date as day
  from user_app_clients c
  union all
  -- Telegram / web: hari mencatat makanan, tanpa versi.
  select m.user_id, m.source, '-',
         (m.logged_at at time zone 'Asia/Jakarta')::date
  from meals m
  where m.source in ('telegram', 'web')
  union all
  -- App lama (< 1.2.1): makanan dari app, tapi app tidak melapor versi di sekitar waktu itu.
  select m.user_id, replace(m.source, 'app-', ''), '< 1.2.1',
         (m.logged_at at time zone 'Asia/Jakarta')::date
  from meals m
  where m.source in ('app-android', 'app-ios')
    and not exists (
      select 1 from user_app_clients c
      where c.user_id = m.user_id
        and c.platform = replace(m.source, 'app-', '')
        and c.last_seen_at >= m.logged_at - interval '10 minutes'
    )
)
select
  coalesce(ev.platform, '(semua)') as platform,
  coalesce(ev.versi, '(semua)')    as versi,
  count(distinct ev.user_id) filter (where ev.day = p.today) as dau,
  count(distinct ev.user_id)                                  as mau,
  round(100.0 * count(distinct ev.user_id) filter (where ev.day = p.today)
        / nullif(count(distinct ev.user_id), 0), 1)           as "dau/mau %"
from ev cross join p
where ev.day > p.today - 30
group by grouping sets ((ev.platform, ev.versi), (ev.platform), ())
order by grouping(ev.platform), ev.platform, grouping(ev.versi), ev.versi desc
