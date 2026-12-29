import type { RenderModel } from '@/lib/landing/render'
import { SECTION_LABELS, type BuilderSection, type SectionKey } from '@/lib/landing/schema'
import { Footer, Header } from '../v2/Chrome'
import { landingFonts } from '../v2/fonts'
import { PlateProvider } from '../v2/Plate'
import { CtaSection, DailyLogSection, FaqSection, HeroSection, HowSection, StatsSection } from '../v2/Sections'
import '../v2/landing.css'
import Features from './Features'
import Testimonials from './Testimonials'

function renderSection(k: SectionKey, model: RenderModel) {
  switch (k) {
    case 'hero': return <HeroSection model={model} />
    case 'dailyLog': return <DailyLogSection model={model} />
    case 'howItWorks': return <HowSection model={model} />
    case 'stats': return <StatsSection model={model} />
    case 'faq': return <FaqSection model={model} />
    case 'cta': return <CtaSection model={model} />
    case 'features': return <Features model={model} />
    case 'testimonials': return <Testimonials data={model.content.testimonials} />
  }
}

/** Builder preview only: dashed outline + "Sedang diedit" label on the active section. */
function Editing({ on, section, children }: { on: boolean; section: BuilderSection; children: React.ReactNode }) {
  // `contents` = no box of its own, so the sticky header still sticks to the page.
  if (!on) return <div data-lb-section={section} className="contents">{children}</div>
  return (
    <div data-lb-section={section} className="lb-editing">
      <span className="lb-editing-label">Sedang diedit · {SECTION_LABELS[section]}</span>
      {children}
    </div>
  )
}

/**
 * The whole landing page: Header (locked top) → the visible middle sections
 * in `order` → Footer (locked bottom). Pure/presentational — used by the
 * public page (server) and by the builder preview (client) alike.
 */
export default function SectionRenderer({ model, highlight }: { model: RenderModel; highlight?: BuilderSection | null }) {
  return (
    <div lang={model.lang} className={`lp ${landingFonts}`}>
      <Editing on={highlight === 'header'} section="header"><Header model={model} /></Editing>
      <PlateProvider hero={model.content.hero} lang={model.lang}>
        <main>
          {model.sections.map(k => (
            <Editing key={k} on={highlight === k} section={k}>{renderSection(k, model)}</Editing>
          ))}
        </main>
      </PlateProvider>
      <Editing on={highlight === 'footer'} section="footer"><Footer model={model} /></Editing>
    </div>
  )
}
