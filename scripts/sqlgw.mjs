#!/usr/bin/env node
// Jalankan SQL di database Gizku lewat SQL gateway (HTTPS), tanpa tunnel dan tanpa MacBook.
//
//   node scripts/sqlgw.mjs staging "select count(*) from users"
//   node scripts/sqlgw.mjs prod "select id, username from users order by created_at desc limit 5"
//   node scripts/sqlgw.mjs staging --write "update users set daily_limit = 5 where id = '...'"
//   node scripts/sqlgw.mjs prod --write --note "kenapa perlu" --file sql/028_x.sql
//   node scripts/sqlgw.mjs prod --status <id>      # hasil permintaan yang tadi menunggu izin
//   node scripts/sqlgw.mjs prod --targets          # cek koneksi dan hak token
//
// Opsi: --write, --note "...", --file <path|->, --max-rows N, --json, --no-wait
//
// Aturan gateway (ditegakkan di server, bukan di skrip ini):
//   staging : baca dan tulis bebas.
//   prod    : baca bebas lewat role baca-saja (kolom rahasia tidak terbaca, `select *` pada tabel
//             itu ditolak). Tulis menunggu tombol Setujui dari Aji di Telegram, berlaku 10 menit.
//
// Env: SQLGW_STG_HOST, SQLGW_PROD_HOST (wajib); SQLGW_STG_TOKEN, SQLGW_PROD_TOKEN (opsional:
// kalau kosong, header Authorization tidak dikirim dan diharapkan ditambahkan oleh proxy
// lingkungan, mis. "Network secrets" di sesi cloud). Detail di CLAUDE.md.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ENVS = {
  staging: { target: 'gizku-staging', prefix: 'SQLGW_STG' },
  prod: { target: 'gizku-prod', prefix: 'SQLGW_PROD' },
}

function fail(msg, code = 1) {
  console.error(msg)
  process.exit(code)
}

function parseArgs(argv) {
  const o = { write: false, wait: true, json: false, rest: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const next = () => (i + 1 < argv.length ? argv[++i] : fail(`opsi ${a} butuh nilai`))
    if (a === '--write') o.write = true
    else if (a === '--json') o.json = true
    else if (a === '--no-wait') o.wait = false
    else if (a === '--targets') o.targets = true
    else if (a === '--note') o.note = next()
    else if (a === '--file') o.file = next()
    else if (a === '--status') o.status = next()
    else if (a === '--max-rows') o.maxRows = Number.parseInt(next(), 10)
    else if (a.startsWith('--')) fail(`opsi tidak dikenal: ${a}`)
    else o.rest.push(a)
  }
  return o
}

const o = parseArgs(process.argv.slice(2))
const envName = o.rest.shift()
const E = ENVS[envName]
if (!E) fail('pakai: node scripts/sqlgw.mjs <staging|prod> [--write] [--note "..."] [--file f.sql] "<SQL>"')

const host = process.env[`${E.prefix}_URL`] || process.env[`${E.prefix}_HOST`]
if (!host) fail(`env ${E.prefix}_HOST belum diisi (alamat gateway ${envName}). Lihat CLAUDE.md bagian SQL gateway.`)
const base = (/^https?:\/\//.test(host) ? host : `https://${host}`).replace(/\/$/, '')
const token = process.env[`${E.prefix}_TOKEN`] || ''

// curl dipakai (bukan fetch) supaya proxy dan sertifikat lingkungan (HTTPS_PROXY, CA bundle) ikut berlaku.
// Token dan body dikirim lewat file konfigurasi sementara, bukan argumen, supaya tidak tampil di daftar proses.
function call(method, path, body) {
  const dir = mkdtempSync(join(tmpdir(), 'sqlgw-'))
  try {
    const lines = [
      `url = "${base}${path}"`,
      `request = "${method}"`,
      'silent', 'show-error', 'max-time = 120',
      'write-out = "\\n%{http_code}"',
    ]
    if (token) lines.push(`header = "Authorization: Bearer ${token.replace(/[^\x21-\x7e]/g, '')}"`)
    if (body !== undefined) {
      writeFileSync(join(dir, 'body.json'), JSON.stringify(body), { mode: 0o600 })
      lines.push('header = "content-type: application/json"', `data-binary = "@${join(dir, 'body.json')}"`)
    }
    writeFileSync(join(dir, 'curl.cfg'), lines.join('\n') + '\n', { mode: 0o600 })
    const r = spawnSync('curl', ['--config', join(dir, 'curl.cfg')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    if (r.error) fail(`curl tidak bisa dijalankan: ${r.error.message}`)
    if (r.status !== 0) fail(`gateway ${envName} tidak terjangkau: ${(r.stderr || '').trim() || 'curl exit ' + r.status}`)
    const cut = r.stdout.lastIndexOf('\n')
    const status = Number.parseInt(r.stdout.slice(cut + 1), 10)
    const text = r.stdout.slice(0, cut)
    let data
    try {
      data = JSON.parse(text)
    } catch {
      fail(`jawaban bukan JSON (HTTP ${status}): ${text.slice(0, 300)}`)
    }
    return { status, data }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function printResults(results) {
  for (const [i, r] of (results || []).entries()) {
    if (results.length > 1) console.log(`-- pernyataan ${i + 1}: ${r.command} ${r.rowCount ?? ''}`.trimEnd())
    if (r.fields?.length) {
      const rows = (r.rows || []).map((row) => row.map((v) => (v === null ? 'NULL' : String(v).replace(/\s+/g, ' '))))
      const w = r.fields.map((f, c) => Math.min(60, Math.max(f.length, ...rows.map((row) => row[c].length))))
      const line = (cells) => cells.map((v, c) => (v.length > 60 ? v.slice(0, 59) + '…' : v).padEnd(w[c])).join(' | ').trimEnd()
      console.log(line(r.fields))
      console.log(w.map((n) => '-'.repeat(n)).join('-+-'))
      for (const row of rows) console.log(line(row))
      console.log(`(${rows.length} baris${r.truncated ? ', TERPOTONG: pakai --max-rows atau persempit query' : ''})`)
    } else if (results.length === 1) {
      console.log(`${r.command} ${r.rowCount ?? ''}`.trimEnd())
    }
  }
}

function finish(d) {
  if (o.json) console.log(JSON.stringify(d, null, 2))
  if (d.status === 'done') {
    if (!o.json) printResults(d.results)
    process.exit(0)
  }
  if (d.status === 'denied') fail('DITOLAK oleh Aji di Telegram. Tidak ada yang dijalankan.', 2)
  if (d.status === 'expired') fail('KEDALUWARSA: tidak ada keputusan dalam 10 menit. Tidak ada yang dijalankan.', 2)
  if (d.status === 'failed') fail(`GAGAL, tidak ada yang berubah: ${d.error}`, 1)
  fail(`status ${d.status} (id ${d.id})`, 3)
}

function need(r, okStatuses) {
  if (!okStatuses.includes(r.status)) {
    if (r.status === 401) fail(`token gateway ${envName} tidak valid atau tidak terkirim (HTTP 401).`)
    fail(`HTTP ${r.status}: ${r.data.error || JSON.stringify(r.data)}`)
  }
  return r.data
}

if (o.targets) {
  console.log(JSON.stringify(need(call('GET', '/v1/targets'), [200]), null, 2))
  process.exit(0)
}
if (o.status) finish(need(call('GET', `/v1/requests/${o.status}`), [200]))

let sql = o.rest.join(' ').trim()
if (o.file) sql = readFileSync(o.file === '-' ? 0 : o.file, 'utf8')
if (!sql.trim()) fail('SQL kosong. Beri SQL sebagai argumen atau lewat --file.')

const body = { target: E.target, mode: o.write ? 'write' : 'read', sql }
if (o.note) body.note = o.note
if (o.maxRows) body.maxRows = o.maxRows
const d = need(call('POST', '/v1/query', body), [200, 202])
if (d.status !== 'pending') finish(d)

console.error(`Menunggu izin Aji di Telegram (berlaku ${Math.round(d.expiresInSec / 60)} menit). ID: ${d.id}`)
if (!o.wait) {
  console.log(d.id)
  process.exit(0)
}
const until = Date.now() + (d.expiresInSec + 45) * 1000
while (Date.now() < until) {
  await new Promise((r) => setTimeout(r, 5000))
  const s = need(call('GET', `/v1/requests/${d.id}`), [200])
  if (s.status !== 'pending' && s.status !== 'running') finish(s)
}
fail(`belum ada keputusan. Cek lagi: node scripts/sqlgw.mjs ${envName} --status ${d.id}`, 3)
