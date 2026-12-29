/** Section landing 2.0 (komponen server; bagian interaktif ada di Plate.tsx). */
import { ChevronDown } from 'lucide-react'
import type { RenderModel } from '@/lib/landing/render'
import { sanitizeFaqHtml } from '@/lib/landing/sanitize'
import { SECTION_ANCHORS } from '@/lib/landing/schema'
import { fill, UI } from '@/lib/landing/ui'
import AuthAwareLink from '../AuthAwareLink'
import StoreBadges from '../sections/StoreBadges'
import { ctaButton } from './cta'
import { MacroBars, PlateStage, Receipt, Remaining } from './Plate'
import { Sticker } from './Sticker'
import { GizkuMark, SCALLOP } from './shapes'
import { DEFAULT_SCREEN_IMAGE } from '@/lib/landing/fallbacks'

export function HeroSection({ model }: { model: RenderModel }) {
  const x = model.content.hero
  return (
    <section id={SECTION_ANCHORS.hero} className="lp-green">
      <PlateStage cta={ctaButton(model)}>
        <h1><span className="lp-word lp-w1">{x.wordLeft}</span> <span className="lp-word lp-w2">{x.wordRight}</span></h1>
        <p className="lp-tagm">{x.tagline}</p>
        <div className="lp-side lp-s1">
          <p>{x.tagline}</p>
          {x.showStoreBadges && <StoreBadges stores={model.stores} lang={model.lang} tone="green" />}
        </div>
      </PlateStage>
    </section>
  )
}

export function DailyLogSection({ model }: { model: RenderModel }) {
  const x = model.content.dailyLog
  return (
    <section id={SECTION_ANCHORS.dailyLog} className="lp-white">
      <div className="lp-wrap lp-note">
        <Receipt />
        <div className="lp-note-text">
          <h2>{x.title}</h2>
          <p>{x.description}</p>
          <MacroBars />
        </div>
      </div>
    </section>
  )
}

export function HowSection({ model }: { model: RenderModel }) {
  const x = model.content.howItWorks
  const tg = model.content.settings.stores.telegram
  const botUrl = tg.status === 'live' ? tg.url.trim() : ''
  const bot = botUrl ? `@${botUrl.split('/').filter(Boolean).pop()}` : 'Gizku bot'
  return (
    <section id={SECTION_ANCHORS.howItWorks} className="lp-white lp-how">
      <div className="lp-wrap">
        <h2>{x.title}</h2>
        <div className="lp-tiles">
          {x.cards.map(c => {
            const [before, after] = c.description.split('{bot}')
            return (
              <article key={c.id} className={`lp-tile lp-tile-${c.kind}`}>
                {c.kind === 'correction' && (
                  <div className="lp-chat" aria-hidden>
                    <span>{c.userMessage}</span>
                    <span>{c.reply}</span>
                  </div>
                )}
                {c.kind === 'remaining' && <Remaining />}
                {c.kind === 'telegram' && c.sticker && <Sticker name={c.sticker} size={104} />}
                <div>
                  <h3>{c.title}</h3>
                  <p>
                    {after === undefined ? fill(c.description, { bot }) : (
                      <>{before}{botUrl ? <a href={botUrl} target="_blank" rel="noopener noreferrer">{bot}</a> : bot}{after}</>
                    )}
                  </p>
                </div>
                {c.kind === 'photo' && c.screenImage && (
                  <div className="lp-shot">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.screenImage} width={780} height={1760} loading="lazy"
                      alt={c.screenImage === DEFAULT_SCREEN_IMAGE[model.lang] ? UI[model.lang].shotAlt : UI[model.lang].shotAltCustom} />
                    <i aria-hidden />
                  </div>
                )}
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}

export function StatsSection({ model }: { model: RenderModel }) {
  const x = model.content.stats
  const colors = ['#ffe45c', '#ffc79a', '#bcdcff', '#c8ecd4']
  return (
    <section id={SECTION_ANCHORS.stats} className="lp-grey">
      <div className="lp-wrap lp-ang">
        <h2>{x.title}</h2>
        <dl className="lp-pir">
          {x.items.map((s, i) => (
            <div key={s.id}>
              <svg viewBox="0 0 640 640" aria-hidden>
                <path d={SCALLOP} fill={colors[i % colors.length]} />
                <circle cx="320" cy="320" r="244" fill="#fff" />
                <circle cx="320" cy="320" r="206" fill="none" stroke="#eef0ec" strokeWidth="5" />
              </svg>
              <dt>{s.label}</dt>
              <dd className="lp-u">{(s.source === 'auto' ? s.resolvedValue : s.value) || '-'}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

export function FaqSection({ model }: { model: RenderModel }) {
  const x = model.content.faq
  return (
    <section id={SECTION_ANCHORS.faq} className="lp-white">
      <div className="lp-wrap lp-faq">
        <div>
          <h2>{x.title}</h2>
          {x.email.trim() && <p>{x.help} <a href={`mailto:${x.email}`}>{x.email}</a>.</p>}
        </div>
        <div>
          {x.items.map(it => (
            <details key={it.id} open={it.openDefault}>
              <summary>{it.question}<ChevronDown size={20} strokeWidth={2.6} aria-hidden /></summary>
              <div className="lp-jwb">
                <GizkuMark size={44} round />
                <div className="faq-answer" dangerouslySetInnerHTML={{ __html: sanitizeFaqHtml(it.answerHtml) }} />
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

export function CtaSection({ model }: { model: RenderModel }) {
  const x = model.content.cta
  const button = ctaButton(model)
  return (
    <section id={SECTION_ANCHORS.cta} className="lp-end">
      <div className="lp-wrap lp-end-text">
        <h2>{x.title}</h2>
        {button.label.trim() && <AuthAwareLink guestHref={button.guestHref} authHref={button.authHref} className="lp-btn lp-end-btn">{button.label}</AuthAwareLink>}
        {x.showBadges && <StoreBadges stores={model.stores} lang={model.lang} tone="lemon" />}
      </div>
      <div className="lp-end-plate" aria-hidden />
      <div className="lp-end-food" aria-hidden>
        {(['nasi-kuning', 'seblak', 'sate-ayam', 'es-kopi-susu'] as const).map(k => <Sticker key={k} name={k} />)}
      </div>
    </section>
  )
}

