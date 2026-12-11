-- Tren DAU harian dan MAU rolling 30 hari per platform, 90 hari terakhir (WIB).
-- Sumber: catatan makanan (meals.source), satu-satunya data harian yang tersimpan saat ini.
-- Jadi "aktif" di sini = mencatat makanan; buka app tanpa mencatat tidak terhitung, dan versi app
-- tidak diketahui. Tren per versi menyusul setelah tabel absen harian (sql/027) aktif.
with p as (
  select (now() at time zone 'Asia/Jakarta')::date as today
),
ev as (
  select distinct m.user_id,
         replace(m.source, 'app-', '') as platform,
         (m.logged_at at time zone 'Asia/Jakarta')::date as day
  from meals m cross join p
  where m.logged_at >= (p.today - 120)::timestamp at time zone 'Asia/Jakarta'
),
days as (
  select d::date as day from p, generate_series(p.today - 89, p.today, interval '1 day') d
),
plat as (select distinct platform from ev)
select
  days.day as tanggal,
  plat.platform,
  count(distinct ev.user_id) filter (where ev.day = days.day) as dau,
  count(distinct ev.user_id)                                    as mau_rolling_30
from days
cross join plat
left join ev on ev.platform = plat.platform and ev.day between days.day - 29 and days.day
group by days.day, plat.platform
order by days.day, plat.platform
