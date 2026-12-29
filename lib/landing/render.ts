/**
 * Render-time view of a LandingContent document — shared by the public page
 * (server) and the builder preview (client), so both apply the exact same
 * "what actually shows" rules:
 *  - teks dipilih sesuai bahasa (`lang`);
 *  - a section renders only if it's visible AND has something to show;
 *  - nav/footer links to a section that doesn't render are dropped;
 *  - angka dan FAQ berstatus draf tidak pernah ikut;
 *  - store: `live` butuh URL, `soon` tampil tanpa tautan, `hidden` hilang;
 *  - legal footer group mirrors the Legal Documents when auto-sync is on.
 */
import { applyYearToken } from './format'
import type { LandingContent, SectionKey, StoreKey } from './schema'
import { localize, type Lang, type Localized } from './text'

export type LegalDocLink = { slug: string; title: string; titleEn?: string }

export type ViewContent = Localized<LandingContent>
export type ViewLink = ViewContent['cta']['link']
export type ViewStore = { key: StoreKey; status: 'live' | 'soon'; url: string }

export type RenderModel = {
  content: ViewContent
  lang: Lang
  /** Middle sections in display order that actually render. */
  sections: SectionKey[]
  rendered: ReadonlySet<SectionKey>
  /** Badge order: Google Play, App Store, Telegram. */
  stores: ViewStore[]
  copyright: string
}

export function sectionHasContent(c: LandingContent, k: SectionKey): boolean {
  switch (k) {
    case 'hero': return !!c.hero.wordLeft.id.trim() || c.hero.foods.length > 0
    case 'dailyLog': return !!c.dailyLog.title.id.trim()
    case 'stats': return c.stats.items.some(i => i.status === 'live')
    case 'howItWorks': return c.howItWorks.cards.length > 0
    case 'features': return c.features.rows.some(r => r.items.length > 0)
    case 'testimonials': return c.testimonials.items.some(t => t.status === 'live' && !!t.consentAt)
    case 'faq': return c.faq.items.some(f => f.status === 'live')
    case 'cta': return !!c.cta.title.id.trim()
  }
}

export function buildRenderModel(
  source: LandingContent,
  opts: { lang?: Lang; legalDocs?: LegalDocLink[]; year?: number } = {},
): RenderModel {
  const lang = opts.lang ?? 'id'
  const sections = source.order.filter(k => source.visibility[k] !== false && sectionHasContent(source, k))
  const rendered = new Set(sections)

  let content = localize(source, lang)
  content = {
    ...content,
    stats: { ...content.stats, items: content.stats.items.filter(i => i.status === 'live') },
    faq: { ...content.faq, items: content.faq.items.filter(i => i.status === 'live') },
  }
  if (content.footer.legalAutoSync && opts.legalDocs?.length) {
    const synced = opts.legalDocs.map(d => ({
      id: `legal_${d.slug}`,
      label: (lang === 'en' && d.titleEn?.trim()) || d.title,
      target: { kind: 'internal' as const, path: `/legal/${d.slug}` },
    }))
    content = {
      ...content,
      footer: { ...content.footer, groups: content.footer.groups.map(g => g.kind === 'legal' ? { ...g, links: synced } : g) },
    }
  }

  const s = source.settings.stores
  const stores: ViewStore[] = (['googlePlay', 'appStore', 'telegram'] as const).flatMap((k): ViewStore[] => {
    const url = s[k].url.trim()
    if (s[k].status === 'soon') return [{ key: k, status: 'soon', url: '' }]
    return s[k].status === 'live' && url ? [{ key: k, status: 'live', url }] : []
  })

  return { content, lang, sections, rendered, stores, copyright: applyYearToken(content.footer.copyright, opts.year) }
}
