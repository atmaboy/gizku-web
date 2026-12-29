/** Header dan footer landing 2.0. */
import { Mail } from 'lucide-react'
import { isTargetVisible, resolveTarget } from '@/lib/landing/links'
import type { RenderModel } from '@/lib/landing/render'
import { SOCIAL_LABELS, type SocialPlatform } from '@/lib/landing/schema'
import { UI } from '@/lib/landing/ui'
import NavAuthArea from '../NavAuthArea'
import CmsLink from '../sections/CmsLink'
import { SocialIcon } from '../sections/icons'
import LanguageSwitch from './LanguageSwitch'
import { GizkuMark } from './shapes'

function Brand({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  return (
    <a href="#top" className="lp-brand">
      {logoUrl
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={logoUrl} alt="" width={44} height={44} />
        : <GizkuMark />}
      <span className="lp-u">{name}</span>
    </a>
  )
}

export function Header({ model }: { model: RenderModel }) {
  const { header, settings, visibility } = model.content
  const t = UI[model.lang]
  const button = resolveTarget(header.button.target, settings)
  return (
    <header className="lp-green lp-header" data-sticky={header.sticky || undefined}>
      <div className="lp-wrap lp-head">
        <Brand name={header.brandName} logoUrl={header.logoUrl} />
        <nav className="lp-navl" aria-label={t.nav}>
          {header.nav.filter(n => n.active && n.label.trim() && isTargetVisible(n.target, visibility, model.rendered)).map(n => (
            <CmsLink key={n.id} link={n} settings={settings} />
          ))}
        </nav>
        <div className="lp-head-end">
          {header.showLanguageSwitch && settings.enPublished && <LanguageSwitch lang={model.lang} />}
          <NavAuthArea
            compact
            label={header.button.label}
            guestHref={button.kind === 'auto' ? button.guestHref : button.href}
            authHref={button.kind === 'auto' ? button.authHref : settings.ctaUrlAuth}
            className="!bg-white !text-[#1b1f1b] !h-11 !px-5 !font-extrabold"
          />
        </div>
      </div>
    </header>
  )
}

function handle(platform: SocialPlatform, url: string): string {
  try {
    const u = new URL(url)
    const last = u.pathname.split('/').filter(Boolean).pop()
    if (last && (platform === 'instagram' || platform === 'telegram' || platform === 'x' || platform === 'tiktok' || platform === 'threads')) {
      return `@${last.replace(/^@/, '')}`
    }
    return u.hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export function Footer({ model }: { model: RenderModel }) {
  const { footer, header, settings, visibility } = model.content
  const t = UI[model.lang]
  const tg = settings.stores.telegram
  const socials = footer.socials
    .map(s => ({ ...s, href: s.platform === 'telegram' ? (tg.status === 'live' ? tg.url.trim() : '') : s.url.trim() }))
    .filter(s => !!s.href)
  const links = footer.groups.flatMap(g => g.links).filter(l => l.label.trim() && isTargetVisible(l.target, visibility, model.rendered))

  return (
    <footer className="lp-foot">
      <div className="lp-wrap lp-ft">
        <div>
          <Brand name={header.brandName} logoUrl={header.logoUrl} />
          <p className="lp-tagline">{footer.tagline}</p>
        </div>
        <div className="lp-sos">
          {socials.map(s => (
            <a key={s.id} href={s.href} target="_blank" rel="noopener noreferrer">
              <SocialIcon platform={s.platform} size={22} />
              <span><small>{SOCIAL_LABELS[s.platform]}</small>{handle(s.platform, s.href)}</span>
            </a>
          ))}
          {footer.supportEmail.trim() && (
            <a href={`mailto:${footer.supportEmail}`}>
              <Mail size={22} aria-hidden />
              <span><small>{footer.supportLabel}</small>{footer.supportEmail}</span>
            </a>
          )}
        </div>
        <div className="lp-kaki">
          <span>{model.copyright}</span>
          <nav aria-label={t.legal}>
            {links.map(l => <CmsLink key={l.id} link={l} settings={settings} />)}
          </nav>
        </div>
      </div>
    </footer>
  )
}
