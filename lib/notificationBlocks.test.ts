import { describe, expect, it } from 'vitest'
import { blocksForApp, readNotificationBlocks, type NotificationBlock } from './notificationBlocks'

const WL = [{ domain: 'gizku.com', includeSubdomains: true }]
const header: NotificationBlock = { type: 'header', text: 'Catat makan lewat Telegram', en: 'Log meals from Telegram' }
const body: NotificationBlock = { type: 'text', format: 'number', text: 'Buka bot\nKirim foto', en: 'Open the bot\nSend a photo' }
const image: NotificationBlock = { type: 'image', src: 'https://x.supabase.co/a.png', width: 1200, height: 600, alt: 'Nasi goreng', en: 'Fried rice', href: null, fit: 'stretch' }
const button: NotificationBlock = { type: 'button', label: 'Sambungkan', en: 'Connect', target: { type: 'screen', value: 'telegram' }, width: 100, align: 'center' }
const id = <T extends NotificationBlock>(b: T): T => ({ ...b, en: '' })
const url = (value: string): NotificationBlock => ({ ...id(button), type: 'button', target: { type: 'url', value } } as NotificationBlock)
const error = (v: unknown) => { const r = readNotificationBlocks(v, WL); return r.ok ? null : r.error }

describe('blok detail notifikasi', () => {
  it('menerima susunan lengkap dua bahasa', () => {
    expect(readNotificationBlocks([header, body, image, button], WL)).toEqual({ ok: true, blocks: [header, body, image, button] })
  })
  it('maksimal 5 blok, header cuma satu di atas', () => {
    expect(error([])).toBe('Isi halaman masih kosong')
    expect(error([header, body, body, body, body, body])).toMatch(/Maksimal 5/)
    expect(error([body, header])).toMatch(/paling atas/)
  })
  it('tombol ke halaman app harus dari daftar', () => {
    expect(error([id(button)])).toBeNull()
    expect(error([{ ...id(button), target: { type: 'screen', value: '/admin' } }])).toBe('Blok 1: Pilih halaman app')
  })
  it('tautan harus https dan ada di whitelist', () => {
    expect(error([url('https://help.gizku.com/x')])).toBeNull()
    expect(error([url('')])).toMatch(/belum diisi/)
    expect(error([url('http://gizku.com')])).toMatch(/belum lengkap/)
    expect(error([url('javascript:alert(1)')])).toMatch(/belum lengkap/)
    expect(error([url('https://toko-lain.com/promo')])).toBe('Blok 1: toko-lain.com belum ada di whitelist')
    expect(error([{ ...id(image), href: 'https://toko-lain.com' }])).toMatch(/whitelist/)
  })
  it('English kosong semua boleh, sebagian tidak', () => {
    expect(error([id(header), id(body)])).toBeNull()
    expect(error([header, id(body)])).toBe('Versi English, blok 2: Tulis teksnya dulu')
  })
  it('batas gambar sama dengan email', () => {
    expect(error([{ ...id(image), width: 599 }])).toMatch(/Selebar layar butuh gambar minimal 600 px/)
    expect(error([{ ...id(image), alt: '' }])).toMatch(/teks pengganti/)
  })
  it('app menerima satu bahasa, English kosong jatuh ke Indonesia', () => {
    expect(blocksForApp([header, button], 'en')).toEqual([{ type: 'header', text: 'Log meals from Telegram' }, { type: 'button', label: 'Connect', target: button.type === 'button' ? button.target : null, width: 100, align: 'center' }])
    expect(blocksForApp([id(header)], 'en')).toEqual([{ type: 'header', text: 'Catat makan lewat Telegram' }])
    expect(JSON.stringify(blocksForApp([header], 'id'))).not.toContain('"en"')
  })
})
