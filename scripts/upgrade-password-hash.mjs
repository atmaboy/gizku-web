#!/usr/bin/env node
// Membungkus password_hash user yang masih format lama dengan scrypt. User tidak perlu ganti password.
// Dijalankan di dalam container app, SESUDAH versi yang mengenal format baru aktif:
//
//   node scripts/upgrade-password-hash.mjs            # hitung saja, tidak mengubah apa pun
//   node scripts/upgrade-password-hash.mjs --apply    # ubah
//
// Aman diulang: baris yang sudah format baru dilewati, dan baris yang password-nya diganti user saat
// skrip berjalan tidak tertimpa. Versi app sebelum 1.26.0 tidak bisa membaca format baru, jadi
// sesudah --apply jangan rollback ke versi lama.
import postgres from 'postgres'
import { isLegacyHash, wrapLegacyHash } from '../lib/password.mjs'

const apply = process.argv.includes('--apply')
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL kosong')
  process.exit(2)
}

const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 1 })
try {
  const rows = await sql`select id, password_hash from users`
  const legacy = rows.filter(r => isLegacyHash(r.password_hash))
  const unknown = rows.filter(r => !isLegacyHash(r.password_hash) && !r.password_hash.startsWith('scrypt$'))
  console.log(`User: ${rows.length}, format lama: ${legacy.length}, format tidak dikenal: ${unknown.length}`)

  if (!apply) {
    console.log('Belum ada yang diubah. Tambahkan --apply untuk menjalankan.')
  } else {
    let changed = 0
    for (const r of legacy) {
      const hash = await wrapLegacyHash(r.password_hash)
      const res = await sql`update users set password_hash = ${hash} where id = ${r.id} and password_hash = ${r.password_hash}`
      changed += res.count
    }
    console.log(`Diubah: ${changed}, dilewati karena berubah saat proses: ${legacy.length - changed}`)
  }
} finally {
  await sql.end()
}
