/** Halaman landing untuk `/` (Indonesia) dan `/en` (Inggris). */
import type { Metadata } from 'next'
import { draftMode } from 'next/headers'
import { redirect } from 'next/navigation'
import SectionRenderer from '@/components/landing/sections/SectionRenderer'
import { landingFonts } from '@/components/landing/v2/fonts'
import LanguageBanner from '@/components/landing/v2/LanguageBanner'
import { hasAdminCookie } from '@/lib/admin'
import { buildRenderModel, type RenderModel } from '@/lib/landing/render'
import { getDraftLanding, getPublishedLanding, type PublishedLanding } from '@/lib/landing/repo'
import type { Lang } from '@/lib/landing/text'

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://gizku.com'
const PATH: Record<Lang, string> = { id: '/', en: '/en' }

/* ─── Content source ─────────────────────────────────────────────────────────
   Visitors: the published document (cached, tag 'landing' — purged on
   "Terbitkan"). Admins who opened "Pratinjau" in the Landing Builder get
   draftMode + a valid admin cookie → the uncached draft instead. Draft mode
   alone (without the cookie) is ignored, so a visitor can't turn it on. ── */
async function loadLanding(): Promise<{ data: PublishedLanding; preview: boolean }> {
  const { isEnabled } = await draftMode()
  if (isEnabled && await hasAdminCookie()) {
    try {
      return { data: await getDraftLanding(), preview: true }
    } catch (e) {
      console.error('[landing] gagal memuat draf — menampilkan versi tayang', e)
    }
  }
  return { data: await getPublishedLanding(), preview: false }
}

export async function landingMetadata(lang: Lang): Promise<Metadata> {
  const { data, preview } = await loadLanding()
  const model = buildRenderModel(data.content, { lang })
  const { title, description, ogImageUrl } = model.content.settings.seo
  const enLive = data.content.settings.enPublished
  const image = { url: ogImageUrl || (lang === 'en' ? '/og/en' : '/opengraph-image'), width: 1200, height: 630 }
  return {
    // `absolute` — the root layout's "%s · Gizku" template would double the brand.
    title: { absolute: title },
    description,
    alternates: {
      canonical: PATH[lang],
      ...(enLive ? { languages: { id: PATH.id, en: PATH.en, 'x-default': PATH.id } } : {}),
    },
    openGraph: {
      title, description, url: PATH[lang], siteName: 'Gizku', type: 'website', images: [image],
      locale: lang === 'en' ? 'en_US' : 'id_ID',
      ...(enLive ? { alternateLocale: lang === 'en' ? 'id_ID' : 'en_US' } : {}),
    },
    twitter: { card: 'summary_large_image', title, description, images: [image.url] },
    ...(preview ? { robots: { index: false, follow: false } } : {}),
  }
}

/* ─── Structured data — only fields backed by real, on-page content
       (no fabricated ratings/review counts). FAQPage only when the FAQ
       section actually renders. ── */
function jsonLd(model: RenderModel) {
  const c = model.content
  const url = `${SITE_URL}${model.lang === 'en' ? '/en' : ''}`
  const out: Record<string, unknown>[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'Gizku',
      url: SITE_URL,
      logo: `${SITE_URL}/icon-512.png`,
      description: c.hero.tagline,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'Gizku',
      url,
      description: c.settings.seo.description,
      applicationCategory: 'HealthApplication',
      operatingSystem: 'Web',
      inLanguage: model.lang,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'IDR' },
    },
  ]
  if (model.rendered.has('faq')) {
    const live = c.faq.items.filter(i => i.question.trim())
    if (live.length) {
      out.push({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        inLanguage: model.lang,
        mainEntity: live.map(i => ({
          '@type': 'Question',
          name: i.question,
          acceptedAnswer: { '@type': 'Answer', text: i.answerHtml },
        })),
      })
    }
  }
  return out
}

// JSON-LD is embedded in a <script>; escape "<" so content can't close the tag.
const ldJson = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c')

export default async function LandingPage({ lang }: { lang: Lang }) {
  const { data, preview } = await loadLanding()
  // `/en` belum diterbitkan → kembali ke Indonesia (admin tetap bisa pratinjau).
  if (lang === 'en' && !preview && !data.content.settings.enPublished) redirect('/')
  const model = buildRenderModel(data.content, { lang, legalDocs: data.legalDocs })

  return (
    <>
      {jsonLd(model).map((d, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(d) }} />
      ))}
      {preview && (
        <div role="status" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-32px)] max-w-[560px] flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2.5 rounded-lg bg-warning-tint border border-warning-border shadow-md text-sm text-ink-900">
          <strong className="font-semibold">Mode pratinjau draf</strong>
          <span>Pengunjung belum melihat perubahan ini.</span>
          <a href="/api/admin/landing-builder/preview?exit=1" className="font-semibold text-link underline underline-offset-2">Keluar pratinjau</a>
        </div>
      )}
      <SectionRenderer model={model} />
      {lang === 'id' && !preview && data.content.settings.enPublished && (
        <div className={landingFonts}><LanguageBanner /></div>
      )}
    </>
  )
}
