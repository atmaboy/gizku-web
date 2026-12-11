-- Adopsi versi: versi app TERBARU tiap user aktif 30 hari terakhir (app 1.2.1+ yang melapor versi).
-- Beda dengan 01: di sini satu user = satu versi (yang terakhir dipakai), jadi persennya menjumlah 100%.
with p as (
  select (now() at time zone 'Asia/Jakarta')::date as today
),
latest as (
  select distinct on (c.user_id, c.platform)
         c.user_id, c.platform, c.app_version, c.last_seen_at
  from user_app_clients c cross join p
  where (c.last_seen_at at time zone 'Asia/Jakarta')::date > p.today - 30
  order by c.user_id, c.platform, c.last_seen_at desc
)
select platform,
       app_version as versi,
       count(*) as user_aktif_30_hari,
       round(100.0 * count(*) / sum(count(*)) over (partition by platform), 1) as "% platform"
from latest
group by platform, app_version
order by platform, string_to_array(regexp_replace(app_version, '[-+].*$', ''), '.')::int[] desc
