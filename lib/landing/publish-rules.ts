/**
 * "Aturan terbit" — the hard limits and rules checked when an admin clicks
 * Terbitkan (and shown live in the builder). Drafts may break these; the
 * published document never does.
 *
 * Errors block publishing (HTTP 422, listed per section in the modal).
 * Warnings don't block — e.g. a visible Testimoni section with 0 live items
 * is auto-hidden instead.
 */
import { htmlTextLength } from './format'
import { BUBBLE_KEYS, type BuilderSection, type LandingContent, type Link, type LinkTarget } from './schema'
import { countMissingEn, type Text } from './text'

export const LIMITS = {
  linkLabel: 40,
  eyebrow: 40,
  word: 12,
  /** Kedua baris judul + spasi: di HP keduanya jadi satu baris. */
  headline: 20,
  afterTry: 60,
  tagline: 160,
  foodName: 24,
  bubble: 140,
  buttonText: 24,
  statItems: 4,
  statLabel: 40,
  statValue: 16,
  sectionTitle: 80,
  sectionSubtitle: 200,
  cardTitle: 48,
  cardDescription: 140,
  chat: 60,
  featuresPerRow: 4,
  featureTitle: 60,
  featureDescription: 160,
  testimonialName: 60,
  testimonialCity: 60,
  quote: 240,
  question: 140,
  answer: 500,
  ctaTitle: 70,
  ctaSubtitle: 200,
  nav: 5,
  footerGroups: 4,
  seoTitle: 60,
  seoDescription: 160,
} as const

export type IssueSection = BuilderSection | 'settings'
export type PublishIssue = { section: IssueSection; message: string; itemId?: string }
export type PublishCheck = { errors: PublishIssue[]; warnings: PublishIssue[] }

const isHttps = (u: string) => /^https:\/\/[^\s/]+\.[^\s]+/i.test(u.trim())
const isMailto = (u: string) => /^mailto:[^\s@]+@[^\s@]+\.[^\s@]+/i.test(u.trim())

export function checkTarget(t: LinkTarget, opts: { allowMailto?: boolean } = {}): string | null {
  if (t.kind === 'external') {
    if (!t.url.trim()) return 'URL belum diisi'
    if (isHttps(t.url)) return null
    if (opts.allowMailto && isMailto(t.url)) return null
    return opts.allowMailto ? 'URL harus diawali https:// atau mailto:' : 'URL eksternal harus diawali https://'
  }
  if (t.kind === 'internal') {
    if (!t.path.startsWith('/') || t.path.startsWith('//')) return 'URL internal harus diawali /'
  }
  return null
}

/**
 * Jumlah teks Inggris yang kosong per halaman builder — hanya untuk isi yang
 * benar-benar tayang (draf, menu nonaktif, dan section tersembunyi dilewati).
 */
export function missingEnglish(c: LandingContent): Partial<Record<IssueSection, number>> {
  const out: Partial<Record<IssueSection, number>> = {}
  const add = (k: IssueSection, v: unknown) => { const n = countMissingEn(v); if (n) out[k] = n }
  const vis = c.visibility
  add('settings', c.settings.seo)
  add('header', [c.header.nav.filter(n => n.active), c.header.button])
  if (vis.hero) add('hero', c.hero)
  if (vis.dailyLog) add('dailyLog', c.dailyLog)
  if (vis.howItWorks) add('howItWorks', c.howItWorks)
  if (vis.stats) add('stats', [c.stats.title, c.stats.items.filter(i => i.status === 'live')])
  if (vis.faq) add('faq', [c.faq.title, c.faq.help, c.faq.items.filter(i => i.status === 'live')])
  if (vis.cta) add('cta', c.cta.title)
  if (vis.features) add('features', c.features)
  if (vis.testimonials) add('testimonials', [c.testimonials.title, c.testimonials.subtitle, c.testimonials.items.filter(i => i.status === 'live')])
  const f = c.footer
  add('footer', [f.tagline, f.supportLabel, f.copyright, f.groups.filter(g => !(g.kind === 'legal' && f.legalAutoSync))])
  return out
}

export function validateForPublish(c: LandingContent): PublishCheck {
  const errors: PublishIssue[] = []
  const warnings: PublishIssue[] = []
  const err = (section: IssueSection, message: string, itemId?: string) => errors.push({ section, message, itemId })
  const warn = (section: IssueSection, message: string, itemId?: string) => warnings.push({ section, message, itemId })
  const max = (section: IssueSection, label: string, v: string, n: number, itemId?: string) => {
    if (v.length > n) err(section, `${label} maksimal ${n} karakter (sekarang ${v.length})`, itemId)
  }
  const required = (section: IssueSection, label: string, v: string, itemId?: string) => {
    if (!v.trim()) err(section, `${label} wajib diisi`, itemId)
  }
  /** Teks dua bahasa: batas panjang untuk keduanya, wajib isi untuk Indonesia. */
  const text = (section: IssueSection, label: string, t: Text, n: number, opts: { required?: boolean; itemId?: string } = {}) => {
    if (opts.required) required(section, label, t.id, opts.itemId)
    max(section, label, t.id, n, opts.itemId)
    max(section, `${label} (English)`, t.en, n, opts.itemId)
  }
  const link = (section: IssueSection, label: string, l: Link, opts: { allowMailto?: boolean } = {}) => {
    text(section, `Label ${label}`, l.label, LIMITS.linkLabel, { required: true })
    const e = checkTarget(l.target, opts)
    if (e) err(section, `${label}: ${e}`)
  }
  const vis = c.visibility

  // ── Settings ──
  const s = c.settings
  for (const [label, url] of [['Tujuan otomatis (belum login)', s.ctaUrlGuest], ['Tujuan otomatis (sudah login)', s.ctaUrlAuth]] as const) {
    if (!(url.startsWith('/') && !url.startsWith('//')) && !isHttps(url)) err('settings', `${label} harus diawali / atau https://`)
  }
  const storeNames = { appStore: 'App Store', googlePlay: 'Google Play', telegram: 'Telegram' } as const
  for (const k of ['appStore', 'googlePlay', 'telegram'] as const) {
    const st = s.stores[k]
    if (st.url.trim() && !isHttps(st.url)) err('settings', `Tautan ${storeNames[k]} harus diawali https://`)
    if (st.status === 'live' && !st.url.trim()) warn('settings', `${storeNames[k]} berstatus Tayang tapi tautannya kosong, badge tidak ditampilkan`)
  }
  text('settings', 'Judul halaman (SEO)', s.seo.title, LIMITS.seoTitle, { required: true })
  text('settings', 'Deskripsi (SEO)', s.seo.description, LIMITS.seoDescription, { required: true })
  if (s.seo.ogImageUrl && !isHttps(s.seo.ogImageUrl)) err('settings', 'Gambar OG harus berupa URL https://')

  // ── Header ──
  const h = c.header
  required('header', 'Nama brand', h.brandName)
  max('header', 'Nama brand', h.brandName, 30)
  if (h.nav.length > LIMITS.nav) err('header', `Menu navigasi maksimal ${LIMITS.nav}`)
  h.nav.forEach((n, i) => {
    if (!n.active) return
    text('header', `Label menu #${i + 1}`, n.label, LIMITS.linkLabel, { required: true, itemId: n.id })
    const e = checkTarget(n.target)
    if (e) err('header', `Menu "${n.label.id || i + 1}": ${e}`, n.id)
  })
  link('header', 'tombol kanan', h.button)
  if (h.logoUrl && !isHttps(h.logoUrl)) err('header', 'Logo harus berupa URL https://')

  // ── Hero & piring ──
  if (vis.hero) {
    const x = c.hero
    text('hero', 'Judul, baris 1', x.wordLeft, LIMITS.word, { required: true })
    text('hero', 'Judul, baris 2', x.wordRight, LIMITS.word, { required: true })
    for (const lang of ['id', 'en'] as const) {
      const line = [x.wordLeft[lang], x.wordRight[lang]].map(w => w.trim()).filter(Boolean).join(' ')
      if (line.length > LIMITS.headline) err('hero', `Judul baris 1 dan 2${lang === 'en' ? ' (English)' : ''} digabung maksimal ${LIMITS.headline} huruf (sekarang ${line.length})`)
    }
    text('hero', 'Kalimat pengantar', x.tagline, LIMITS.tagline)
    text('hero', 'Ajakan setelah mencoba', x.afterTry, LIMITS.afterTry, { required: true })
    x.foods.forEach((f, i) => text('hero', `Nama makanan #${i + 1}`, f.name, LIMITS.foodName, { required: true, itemId: f.id }))
    BUBBLE_KEYS.forEach(k => text('hero', 'Balon chat', x.bubbles[k], LIMITS.bubble, { required: true }))
    Object.values(x.labels).forEach(t => text('hero', 'Teks tombol', t, LIMITS.buttonText, { required: true }))
    if (x.foods.length === 0) warn('hero', 'Belum ada makanan, piring tampil kosong')
  }

  // ── Catatan harian ──
  if (vis.dailyLog) {
    text('dailyLog', 'Judul', c.dailyLog.title, LIMITS.sectionTitle, { required: true })
    text('dailyLog', 'Deskripsi', c.dailyLog.description, LIMITS.sectionSubtitle)
  }

  // ── Cara pakai ──
  if (vis.howItWorks) {
    const x = c.howItWorks
    text('howItWorks', 'Judul', x.title, LIMITS.sectionTitle, { required: true })
    x.cards.forEach((it, i) => {
      text('howItWorks', `Judul kartu ${i + 1}`, it.title, LIMITS.cardTitle, { required: true, itemId: it.id })
      text('howItWorks', `Deskripsi kartu ${i + 1}`, it.description, LIMITS.cardDescription, { itemId: it.id })
      if (it.kind === 'correction') {
        text('howItWorks', 'Pesan koreksi', it.userMessage, LIMITS.chat, { required: true, itemId: it.id })
        text('howItWorks', 'Balasan', it.reply, LIMITS.chat, { required: true, itemId: it.id })
      }
    })
    if (x.cards.length === 0) warn('howItWorks', 'Belum ada kartu, section Cara pakai tidak ditampilkan')
  }

  // ── Statistik ──
  if (vis.stats) {
    const x = c.stats
    text('stats', 'Judul', x.title, LIMITS.sectionTitle)
    const live = x.items.filter(i => i.status === 'live')
    if (live.length > LIMITS.statItems) err('stats', `Angka tayang maksimal ${LIMITS.statItems}`)
    live.forEach((it, i) => {
      text('stats', `Label angka #${i + 1}`, it.label, LIMITS.statLabel, { required: true, itemId: it.id })
      if (it.source === 'auto' && !it.metric) err('stats', `Angka #${i + 1}: pilih metrik otomatis`, it.id)
      if (it.source === 'manual') {
        required('stats', `Nilai angka #${i + 1}`, it.value, it.id)
        max('stats', `Nilai angka #${i + 1}`, it.value, LIMITS.statValue, it.id)
      }
    })
    if (live.length === 0) warn('stats', 'Belum ada angka tayang, section Statistik tidak ditampilkan')
  }

  // ── Fitur ──
  if (vis.features) {
    const x = c.features
    text('features', 'Label kecil', x.eyebrow, LIMITS.eyebrow)
    text('features', 'Judul', x.title, LIMITS.sectionTitle, { required: true })
    text('features', 'Deskripsi', x.subtitle, LIMITS.sectionSubtitle)
    x.rows.forEach((row, r) => {
      if (row.items.length > LIMITS.featuresPerRow) err('features', `Baris ${r + 1}: fitur maksimal ${LIMITS.featuresPerRow}`)
      if (row.visual.kind === 'image' && !row.visual.imageUrl && row.items.length > 0) err('features', `Baris ${r + 1}: gambar kustom belum diupload`)
      row.items.forEach(it => {
        text('features', 'Judul fitur', it.title, LIMITS.featureTitle, { required: true, itemId: it.id })
        text('features', 'Deskripsi fitur', it.description, LIMITS.featureDescription, { itemId: it.id })
      })
    })
    if (x.rows.every(r => r.items.length === 0)) warn('features', 'Belum ada fitur, section Fitur tidak ditampilkan')
  }

  // ── Testimoni ──
  {
    const x = c.testimonials
    x.items.forEach((it, i) => {
      const who = it.name.trim() || `#${i + 1}`
      if (it.status === 'live' && !it.consentAt) err('testimonials', `Testimoni ${who}: status Tayang wajib ada izin pengguna`, it.id)
      if (it.status !== 'live') return
      required('testimonials', `Nama testimoni #${i + 1}`, it.name, it.id)
      max('testimonials', `Nama testimoni ${who}`, it.name, LIMITS.testimonialName, it.id)
      max('testimonials', `Kota testimoni ${who}`, it.city, LIMITS.testimonialCity, it.id)
      text('testimonials', `Kutipan testimoni ${who}`, it.quote, LIMITS.quote, { required: true, itemId: it.id })
      if (it.avatarUrl && !isHttps(it.avatarUrl)) err('testimonials', `Foto testimoni ${who} harus URL https://`, it.id)
    })
    if (vis.testimonials) {
      text('testimonials', 'Judul', x.title, LIMITS.sectionTitle, { required: true })
      text('testimonials', 'Deskripsi', x.subtitle, LIMITS.sectionSubtitle)
      if (!x.items.some(it => it.status === 'live' && it.consentAt)) {
        warn('testimonials', 'Belum ada testimoni Tayang, section Testimoni otomatis disembunyikan')
      }
    }
  }

  // ── FAQ ──
  if (vis.faq) {
    const x = c.faq
    text('faq', 'Judul', x.title, LIMITS.sectionTitle, { required: true })
    text('faq', 'Kalimat bantuan', x.help, LIMITS.sectionSubtitle)
    if (x.email.trim() && !isMailto(`mailto:${x.email.trim()}`)) err('faq', 'Alamat email bantuan tidak valid')
    x.items.forEach((it, i) => {
      if (it.status !== 'live') return
      text('faq', `Pertanyaan #${i + 1}`, it.question, LIMITS.question, { required: true, itemId: it.id })
      if (!it.answerHtml.id.replace(/<[^>]*>/g, '').trim()) err('faq', `Jawaban "${it.question.id}" wajib diisi`, it.id)
      for (const html of [it.answerHtml.id, it.answerHtml.en]) {
        if (htmlTextLength(html) > LIMITS.answer) err('faq', `Jawaban "${it.question.id}" maksimal ${LIMITS.answer} karakter`, it.id)
      }
    })
    if (!x.items.some(it => it.status === 'live')) warn('faq', 'Belum ada pertanyaan Tayang, section FAQ tidak ditampilkan')
  }

  // ── CTA ──
  if (vis.cta) {
    text('cta', 'Judul', c.cta.title, LIMITS.ctaTitle, { required: true })
  }

  // ── Footer ──
  {
    const x = c.footer
    text('footer', 'Tagline', x.tagline, LIMITS.tagline)
    text('footer', 'Label bantuan', x.supportLabel, LIMITS.linkLabel)
    if (x.supportEmail.trim() && !isMailto(`mailto:${x.supportEmail.trim()}`)) err('footer', 'Alamat email bantuan tidak valid')
    if (x.groups.length > LIMITS.footerGroups) err('footer', `Grup link maksimal ${LIMITS.footerGroups}`)
    x.groups.forEach(g => {
      required('footer', 'Nama grup link', g.name.id, g.id)
      if (g.kind === 'legal' && x.legalAutoSync) return
      g.links.forEach(l => {
        required('footer', `Label link di grup "${g.name.id}"`, l.label.id, l.id)
        const e = checkTarget(l.target, { allowMailto: true })
        if (e) err('footer', `Link "${l.label.id}" (${g.name.id}): ${e}`, l.id)
      })
    })
    x.socials.forEach(so => {
      if (so.platform === 'telegram') return
      if (so.url.trim() && !isHttps(so.url)) err('footer', `Sosial media ${so.platform}: URL harus diawali https://`, so.id)
    })
    text('footer', 'Teks catatan', x.copyright, LIMITS.sectionSubtitle, { required: true })
  }

  // ── Bahasa Inggris ──
  if (s.enPublished) {
    for (const [section, n] of Object.entries(missingEnglish(c)) as [IssueSection, number][]) {
      err(section, `${n} teks Inggris masih kosong (isi, atau matikan halaman /en di Pengaturan global)`)
    }
  }

  return { errors, warnings }
}
