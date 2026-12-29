'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { IconHistory, IconCamera, IconClose, IconProgress } from './icons'
import { CAPTURE_MENU_ID, useCapture } from '@/components/capture/CaptureContext'
import { useTranslation } from '@/lib/i18n/LanguageContext'

/** Tinggi area yang ditempati nav melayang (tanpa safe area): 12 jarak bawah + 64 tombol + 24 napas. */
export const FLOATING_NAV_CLEARANCE = 100

/**
 * Nav bawah melayang (sama dengan app mobile): pil kaca berisi tab, dan tombol kamera bulat terpisah
 * di kanan yang membuka menu Ambil Foto / Pilih dari Galeri. Saat menu terbuka, ikon kamera berputar
 * jadi X dan nav tetap di atas scrim supaya bisa dipakai untuk menutup.
 */
export default function BottomNav() {
  const pathname = usePathname()
  const { toggleCaptureMenu, menuOpen } = useCapture()
  const { t } = useTranslation()

  const TABS = [
    { href: '/main/riwayat', label: t('nav.riwayat'), icon: IconHistory },
    { href: '/main/progres', label: t('nav.stats'), icon: IconProgress },
  ] as const

  return (
    <nav
      aria-label={t('nav.ariaLabel')}
      className="fixed left-0 right-0 bottom-0 z-[260] pointer-events-none"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)' }}
    >
      <div className="max-w-[480px] mx-auto px-5 flex items-center gap-3">
        <div className="gz-nav-pill pointer-events-auto flex-1 flex gap-1 p-1.5 rounded-[36px]">
          {TABS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(href + '/')
            const iconColor = active ? 'var(--color-icon-active)' : 'var(--color-icon-secondary)'
            const labelColor = active ? 'var(--color-text-onbrand)' : 'var(--color-icon-secondary)'
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className="gz-press flex-1 h-14 rounded-[28px] flex flex-col items-center justify-center gap-[3px] transition-colors duration-150"
                style={{ background: active ? 'var(--color-bg-active-tile)' : 'transparent' }}
              >
                <Icon size={24} color={iconColor} />
                <span className="text-[11px] leading-[14px] font-semibold" style={{ color: labelColor }}>{label}</span>
              </Link>
            )
          })}
        </div>

        <button
          type="button"
          onClick={toggleCaptureMenu}
          aria-label={t('nav.captureAriaLabel')}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-controls={CAPTURE_MENU_ID}
          data-open={menuOpen ? 'true' : 'false'}
          className="gz-camera gz-press pointer-events-auto shrink-0 w-16 h-16 rounded-full flex items-center justify-center cursor-pointer"
        >
          <span className="gz-camera-icon relative w-7 h-7" aria-hidden>
            <span className="gz-camera-layer gz-camera-cam absolute inset-0 flex items-center justify-center">
              <IconCamera size={28} color="var(--color-text-onaccent)" />
            </span>
            <span className="gz-camera-layer gz-camera-close absolute inset-0 flex items-center justify-center">
              <IconClose size={28} color="var(--color-text-onaccent)" />
            </span>
          </span>
        </button>
      </div>
    </nav>
  )
}
