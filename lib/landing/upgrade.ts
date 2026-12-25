/**
 * Dokumen landing versi 1 (satu bahasa) → versi 2 (dua bahasa).
 * Teks lama masuk ke `id`, `en` dikosongkan; bagian yang belum ada di v1
 * diisi dari konten desain (lib/landing/defaults.ts).
 */
import { cloneDefault } from './defaults'
import { htmlTextLength } from './format'
import { tx, type Text } from './text'

/* Bentuk v1 sengaja longgar: hanya field yang dipindahkan yang dibaca. */
/* eslint-disable @typescript-eslint/no-explicit-any */
type V1 = any

const old = (v: unknown, fallback: Text): Text => (typeof v === 'string' && v.trim() ? tx(v) : fallback)
const oldLink = (l: V1) => ({ label: tx(String(l?.label ?? '')), target: l?.target ?? { kind: 'auto' } })

export function upgradeV1(raw: unknown): unknown {
  const v = raw as V1
  if (!v || typeof v !== 'object' || !v.settings) return raw
  const c = cloneDefault()

  const store = (s: V1) => ({ status: s?.enabled ? 'live' as const : 'hidden' as const, url: String(s?.url ?? '') })
  c.settings = {
    ctaUrlGuest: v.settings.ctaUrlGuest ?? c.settings.ctaUrlGuest,
    ctaUrlAuth: v.settings.ctaUrlAuth ?? c.settings.ctaUrlAuth,
    stores: {
      appStore: store(v.settings.stores?.appStore),
      googlePlay: store(v.settings.stores?.googlePlay),
      telegram: store(v.settings.stores?.telegram),
    },
    seo: {
      title: old(v.settings.seo?.title, c.settings.seo.title),
      description: old(v.settings.seo?.description, c.settings.seo.description),
      ogImageUrl: v.settings.seo?.ogImageUrl ?? null,
    },
    enPublished: false,
  }

  const h = v.header
  if (h) {
    c.header = {
      brandName: h.brandName ?? c.header.brandName,
      logoUrl: h.logoUrl ?? null,
      nav: (h.nav ?? []).map((n: V1) => ({ id: n.id, label: tx(String(n.label ?? '')), target: n.target, active: !!n.active })),
      button: h.button ? oldLink(h.button) : c.header.button,
      sticky: !!h.sticky,
      showLanguageSwitch: true,
    }
  }
  if (v.hero) c.hero.showStoreBadges = v.hero.showStoreBadges !== false

  if (v.stats?.items) {
    c.stats.items = v.stats.items.map((it: V1) => ({
      id: it.id, source: it.source, metric: it.metric, format: it.format, value: it.value ?? '',
      label: tx(String(it.label ?? '')), status: 'live' as const, resolvedValue: it.resolvedValue ?? null,
    }))
  }
  if (v.howItWorks) c.howItWorks.title = old(v.howItWorks.title, c.howItWorks.title)

  const rows = v.features?.rows
  if (rows) {
    c.features = {
      eyebrow: tx(v.features.eyebrow ?? ''), title: tx(v.features.title ?? ''), subtitle: tx(v.features.subtitle ?? ''),
      rows: rows.map((r: V1) => ({
        visual: r.visual,
        items: (r.items ?? []).map((f: V1) => ({ id: f.id, icon: f.icon, title: tx(f.title ?? ''), description: tx(f.description ?? '') })),
      })) as typeof c.features.rows,
    }
  }
  const t = v.testimonials
  if (t) {
    c.testimonials = {
      eyebrow: tx(t.eyebrow ?? ''), title: tx(t.title ?? ''), subtitle: tx(t.subtitle ?? ''),
      autoplay: !!t.autoplay, showRating: !!t.showRating,
      items: (t.items ?? []).map((i: V1) => ({ ...i, quote: tx(i.quote ?? '') })),
    }
  }
  if (v.faq?.items) {
    c.faq.title = old(v.faq.title, c.faq.title)
    c.faq.items = v.faq.items.map((i: V1) => ({
      id: i.id, question: tx(i.question ?? ''),
      answerHtml: tx(htmlTextLength(String(i.answerHtml ?? '')) ? i.answerHtml : ''),
      openDefault: !!i.openDefault, status: i.status === 'live' ? 'live' as const : 'draft' as const,
    }))
  }
  if (v.cta) c.cta.title = old(v.cta.title, c.cta.title)

  const f = v.footer
  if (f) {
    c.footer = {
      ...c.footer,
      tagline: old(f.tagline, c.footer.tagline),
      socials: f.socials ?? c.footer.socials,
      groups: (f.groups ?? []).map((g: V1) => ({
        id: g.id, name: tx(g.name ?? ''), kind: g.kind,
        links: (g.links ?? []).map((l: V1) => ({ id: l.id, ...oldLink(l) })),
      })),
      legalAutoSync: !!f.legalAutoSync,
      copyright: old(f.copyright, c.footer.copyright),
    }
  }

  // Urutan & tampil/sembunyi: Fitur dan Testimoni disembunyikan (K7).
  if (v.visibility) {
    for (const k of ['hero', 'stats', 'howItWorks', 'faq', 'cta'] as const) c.visibility[k] = v.visibility[k] !== false
  }
  return c
}
