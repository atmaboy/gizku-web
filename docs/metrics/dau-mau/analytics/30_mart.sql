-- DB analytics, jalankan SEKALI sebagai pemilik schema mart. View dibaca Metabase (metabase_ro).

-- DAU per hari per platform × versi (riwayat penuh sejak core.activity_client mulai terisi).
create or replace view mart.platform_versi_harian as
select day as tanggal, platform, app_version as versi, count(distinct user_id) as dau
from core.activity_client
group by day, platform, app_version;

-- Ringkasan per platform × versi untuk hari LENGKAP terakhir (kemarin, WIB): ETL jalan 01:00,
-- jadi data hari ini belum ada. MAU = user unik 30 hari yang berakhir kemarin.
-- Baris versi '(semua)' = subtotal platform; platform '(semua)' = total unik semua kanal.
create or replace view mart.platform_versi_ringkasan as
with p as (select (now() at time zone 'Asia/Jakarta')::date - 1 as hari)
select p.hari                             as tanggal,
       coalesce(a.platform, '(semua)')    as platform,
       coalesce(a.app_version, '(semua)') as versi,
       count(distinct a.user_id) filter (where a.day = p.hari)  as dau,
       count(distinct a.user_id)                                 as mau_30_hari,
       round(100.0 * count(distinct a.user_id) filter (where a.day = p.hari)
             / nullif(count(distinct a.user_id), 0), 1)         as stickiness_pct
from core.activity_client a cross join p
where a.day between p.hari - 29 and p.hari
group by grouping sets ((p.hari, a.platform, a.app_version), (p.hari, a.platform), (p.hari));

-- Tren per platform: DAU harian dan MAU rolling 30 hari, sejak hari pertama ada data.
create or replace view mart.platform_harian as
with hari as (
  select d::date as tanggal
  from generate_series((select min(day) from core.activity_client),
                       (now() at time zone 'Asia/Jakarta')::date, interval '1 day') d
),
plat as (select distinct platform from core.activity_client),
ev as (select distinct user_id, day, platform from core.activity_client)
select h.tanggal, pl.platform,
       count(distinct ev.user_id) filter (where ev.day = h.tanggal) as dau,
       count(distinct ev.user_id)                                    as mau_rolling_30
from hari h
cross join plat pl
left join ev on ev.platform = pl.platform and ev.day between h.tanggal - 29 and h.tanggal
group by h.tanggal, pl.platform;

-- MAU per bulan kalender per platform × versi.
create or replace view mart.platform_versi_bulanan as
select date_trunc('month', day)::date as bulan, platform, app_version as versi,
       count(distinct user_id) as mau
from core.activity_client
group by 1, 2, 3;

-- Adopsi versi: versi TERBARU tiap user app yang aktif 30 hari (berakhir kemarin) (menjumlah 100% per platform).
create or replace view mart.versi_terpasang as
with p as (select (now() at time zone 'Asia/Jakarta')::date - 1 as hari),
latest as (
  select distinct on (a.user_id, a.platform) a.user_id, a.platform, a.app_version
  from core.activity_client a cross join p
  where a.day between p.hari - 29 and p.hari and a.platform in ('android', 'ios') and a.app_version <> '< 1.2.1'
  order by a.user_id, a.platform, a.day desc,
           string_to_array(regexp_replace(a.app_version, '[-+].*$', ''), '.')::int[] desc
)
select platform, app_version as versi, count(*) as user_aktif_30_hari,
       round(100.0 * count(*) / sum(count(*)) over (partition by platform), 1) as persen_platform
from latest
group by platform, app_version;

grant select on mart.platform_versi_harian, mart.platform_versi_ringkasan, mart.platform_harian,
                mart.platform_versi_bulanan, mart.versi_terpasang to metabase_ro;
