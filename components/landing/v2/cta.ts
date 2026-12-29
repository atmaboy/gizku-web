/** Tombol ajakan dari Header, dipakai juga di piring dan penutup. */
import { resolveTarget } from '@/lib/landing/links'
import type { RenderModel } from '@/lib/landing/render'

export type CtaButton = { label: string; guestHref: string; authHref: string }

export function ctaButton(model: RenderModel): CtaButton {
  const { header, settings } = model.content
  const t = resolveTarget(header.button.target, settings)
  return {
    label: header.button.label,
    guestHref: t.kind === 'auto' ? t.guestHref : t.href,
    authHref: t.kind === 'auto' ? t.authHref : settings.ctaUrlAuth,
  }
}
