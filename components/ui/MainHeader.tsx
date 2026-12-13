'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { IconSettings } from './icons'
import { useTranslation } from '@/lib/i18n/LanguageContext'

/** Header halaman tab (Riwayat, Progres): wordmark di tengah, tombol Pengaturan di kanan atas (sama dengan app mobile). */
export default function MainHeader() {
  const { t } = useTranslation()
  const pathname = usePathname()
  return (
    <div className="flex items-center justify-between px-3 pb-1.5" style={{ paddingTop: 'calc(12px + env(safe-area-inset-top, 0px))' }}>
      <div className="w-11 h-11" aria-hidden />
      <span className="text-xl font-semibold text-primary tracking-tight">Gizku</span>
      <Link
        href="/main/settings"
        // Tombol kembali di Pengaturan kembali ke tab asal (Riwayat atau Progres).
        onClick={() => { try { sessionStorage.setItem('gz_settings_from', pathname) } catch { /* private mode */ } }}
        aria-label={t('nav.settings')}
        className="gz-press w-11 h-11 rounded-full flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500"
      >
        <IconSettings size={24} color="var(--color-icon-default, #241e19)" />
      </Link>
    </div>
  )
}
