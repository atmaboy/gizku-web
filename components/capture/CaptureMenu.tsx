'use client'

import { IconCamera, IconGallery } from '@/components/ui/icons'
import { useTranslation } from '@/lib/i18n/LanguageContext'
import { CAPTURE_MENU_ID } from './CaptureContext'

/** Menu tangkap: selalu ter-mount supaya bisa dianimasikan masuk/keluar (lihat .gz-capture di globals.css). */
export default function CaptureMenu({ open, onClose, onCamera, onGallery }: {
  open: boolean; onClose: () => void; onCamera: () => void; onGallery: () => void
}) {
  const { t } = useTranslation()
  return (
    <div
      className="gz-capture fixed inset-0 z-[250]"
      data-open={open ? 'true' : 'false'}
      aria-hidden={!open}
      onClick={onClose}
    >
      <div className="gz-capture-scrim absolute inset-0" style={{ background: 'var(--color-bg-scrim)' }} />
      <div className="relative h-full max-w-[480px] mx-auto">
        <div
          id={CAPTURE_MENU_ID}
          role="menu"
          aria-label={t('nav.captureAriaLabel')}
          className="absolute flex flex-col items-end gap-3.5"
          style={{ right: 20, bottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px + 64px + 16px)' }}
        >
          <button
            type="button"
            role="menuitem"
            tabIndex={open ? 0 : -1}
            onClick={e => { e.stopPropagation(); onCamera() }}
            className="gz-capture-row flex items-center gap-2.5 cursor-pointer"
            style={{ ['--gz-row-delay' as string]: '60ms' }}
            data-capture-first
          >
            <span className="whitespace-nowrap text-sm font-medium text-primary bg-surface shadow-sm px-3 py-1.5 rounded-sm">
              {t('nav.takePhoto')}
            </span>
            <span className="w-16 h-16 rounded-full bg-surface shadow-md flex items-center justify-center">
              <IconCamera size={24} color="var(--color-text-primary)" />
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            tabIndex={open ? 0 : -1}
            onClick={e => { e.stopPropagation(); onGallery() }}
            className="gz-capture-row flex items-center gap-2.5 cursor-pointer"
            style={{ ['--gz-row-delay' as string]: '0ms' }}
          >
            <span className="whitespace-nowrap text-sm font-medium text-primary bg-surface shadow-sm px-3 py-1.5 rounded-sm">
              {t('nav.pickGallery')}
            </span>
            <span className="w-16 h-16 rounded-full bg-surface shadow-md flex items-center justify-center">
              <IconGallery size={24} color="var(--color-text-primary)" />
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}
