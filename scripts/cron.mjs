#!/usr/bin/env node
// Memicu satu endpoint /api/cron/<nama> dari dalam container app. Dipakai oleh Scheduled Tasks
// Coolify (app production dan staging), menggantikan cron-job.org.
//
//   node scripts/cron.mjs send-scheduled-blasts
//   node scripts/cron.mjs prune-notifications
//
// Memanggil http://127.0.0.1:$PORT/api/cron/<nama> (PORT default 3000) dengan header
// Authorization: Bearer $CRON_SECRET, lalu mencetak status dan isi respons ke log.
// Keluar dengan kode 1 bila HTTP bukan 2xx, app tidak bisa dihubungi, atau lewat batas waktu,
// supaya Coolify menandai eksekusi sebagai gagal dan mengirim notifikasi.
//
// Env: CRON_SECRET (wajib di production), PORT, CRON_BASE_URL (opsional, ganti alamat dasar),
// CRON_TIMEOUT_MS (opsional, default 120000).

const name = process.argv[2]
if (!name || !/^[a-z0-9-]+$/.test(name)) {
  console.error('Pakai: node scripts/cron.mjs <nama-cron>   (mis. send-scheduled-blasts)')
  process.exit(2)
}

const base = (process.env.CRON_BASE_URL || `http://127.0.0.1:${process.env.PORT || 3000}`).replace(/\/+$/, '')
const url = `${base}/api/cron/${name}`
const timeoutMs = Number(process.env.CRON_TIMEOUT_MS) || 120_000
const secret = process.env.CRON_SECRET

const headers = {}
if (secret) headers.authorization = `Bearer ${secret}`
else console.error('PERINGATAN: CRON_SECRET kosong. Endpoint /api/cron/* menolak semua panggilan (503); isi env ini di Coolify.')

const started = Date.now()
const stamp = () => new Date().toISOString()

try {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) })
  const body = (await res.text()).slice(0, 2000)
  const ms = Date.now() - started
  const line = `${stamp()} ${name} HTTP ${res.status} ${ms}ms ${body}`
  if (res.ok) {
    console.log(line)
  } else {
    console.error(`GAGAL ${line}`)
    process.exit(1)
  }
} catch (err) {
  const reason = err?.name === 'TimeoutError' ? `tidak selesai dalam ${timeoutMs}ms` : (err?.cause?.code || err?.message || String(err))
  console.error(`GAGAL ${stamp()} ${name} ${url}: ${reason}`)
  process.exit(1)
}
