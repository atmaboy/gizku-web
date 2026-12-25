'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import ScreenHeader from '@/components/ui/ScreenHeader'
import Card from '@/components/ui/Card'
import Dialog from '@/components/ui/Dialog'
import {
  IconTelegram, IconLock, IconMail, IconReport, IconInfo, IconLogout, IconHistory, IconGlobe, IconTrendingUp, IconChevronRight,
} from '@/components/ui/icons'
import { useTranslation } from '@/lib/i18n/LanguageContext'

type Profile = {
  username: string
  email: string | null
  createdAt: string
  totalMeals: number
  telegramId: string | null
  telegramUsername: string | null
}

type LimitSummary = {
  dailyLimit: number
  used: number
  remaining: number
  activeTier: { label: string; expiresAt: string } | null
  featureEnabled: boolean
}

function authHeaders() {
  return { Authorization: `Bearer ${localStorage.getItem('nl_token') || ''}` }
}

function fmtJoined(iso: string, locale: string) {
  return new Date(iso).toLocaleDateString(locale, { month: 'long', year: 'numeric' })
}

function fmtLimitDate(iso: string, locale: string) {
  return new Date(iso).toLocaleDateString(locale, { day: '2-digit', month: 'long', year: 'numeric' })
}

function settingsBackHref() {
  try {
    const from = sessionStorage.getItem('gz_settings_from')
    if (from === '/main/riwayat' || from === '/main/progres') return from
  } catch { /* private mode */ }
  return '/main/riwayat'
}

export default function SettingsPage() {
  const router = useRouter()
  const { t, language } = useTranslation()
  const locale = language === 'en' ? 'en-US' : 'id-ID'
  const [profile, setProfile] = useState<Profile | null>(null)
  const [logoutConfirm, setLogoutConfirm] = useState(false)
  const [limitSummary, setLimitSummary] = useState<LimitSummary | null>(null)

  useEffect(() => {
    fetch('/api/user?action=profile', { headers: authHeaders(), cache: 'no-store' })
      .then(res => {
        if (res.status === 401) { router.replace('/login'); return null }
        return res.json()
      })
      .then(data => { if (data?.user) setProfile(data.user) })
      .catch(() => {})

    fetch('/api/limit?action=summary', { headers: authHeaders(), cache: 'no-store' })
      .then(res => (res.ok ? res.json() : null))
      .then(data => { if (data) setLimitSummary(data) })
      .catch(() => {})
  }, [router])

  function logout() {
    localStorage.removeItem('nl_token')
    localStorage.removeItem('nl_user')
    localStorage.removeItem('nl_must_change_password')
    router.replace('/login')
  }

  const initial = profile?.username?.[0]?.toUpperCase() ?? 'U'
  const usedPct = limitSummary && limitSummary.dailyLimit > 0 ? Math.min(100, Math.round((limitSummary.used / limitSummary.dailyLimit) * 100)) : 0

  return (
    <div className="flex flex-col min-h-0 flex-1">
      <ScreenHeader title={t('settingsHome.title')} onBack={() => router.push(settingsBackHref())} />

      <div className="flex-1 overflow-auto px-4 pb-8">
        <div className="h-4" />

        {/* Profil */}
        <div className="rounded-xl bg-brand text-white p-4 mb-4 flex items-center gap-3.5">
          <div className="w-[60px] h-[60px] rounded-full bg-accent text-accent-on flex items-center justify-center shrink-0" aria-hidden>
            <span className="text-2xl font-bold">{initial}</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-lg font-semibold mb-1 truncate">@{profile?.username ?? '…'}</div>
            {profile ? (
              <>
                <div className="text-xs opacity-90 leading-[18px]">{t('settingsHome.registeredSince', { date: fmtJoined(profile.createdAt, locale) })}</div>
                <div className="text-xs opacity-90 leading-[18px]">{t('settingsHome.mealsAnalyzed', { count: profile.totalMeals })}</div>
              </>
            ) : (
              <div className="flex flex-col gap-1.5 mt-0.5">
                <div className="gizku-skeleton h-[11px] w-[70%]" />
                <div className="gizku-skeleton h-[11px] w-[45%]" />
              </div>
            )}
          </div>
        </div>

        {/* Limit analisa: pemakaian hari ini, bar, sisa, Ajukan Penambahan + tombol ikon Riwayat Limit */}
        <Card className="p-4 mb-4 flex flex-col gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-[30px] h-[30px] rounded-full flex items-center justify-center shrink-0" style={{ background: 'var(--color-bg-muted)' }}>
              <IconTrendingUp size={16} color="var(--color-text-link)" />
            </div>
            <div className="flex-1 text-md font-semibold text-primary">{t('settingsHome.limitTitle')}</div>
            {limitSummary ? (
              <div className="text-base font-semibold text-primary tabular-nums">
                {t('settingsHome.usedCount', { used: limitSummary.used, total: limitSummary.dailyLimit })}
                <span className="text-xs font-medium text-secondary"> {t('settingsHome.todayWord')}</span>
              </div>
            ) : <div className="gizku-skeleton h-4 w-[72px]" />}
          </div>

          {limitSummary ? (
            <>
              <div
                className="h-2 rounded bg-muted overflow-hidden"
                role="progressbar"
                aria-label={t('settingsHome.usedOfLimit', { used: limitSummary.used, total: limitSummary.dailyLimit, remaining: limitSummary.remaining })}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={usedPct}
              >
                <div className="h-full bg-brand rounded" style={{ width: `${usedPct}%` }} />
              </div>
              <div className="text-xs text-secondary">
                {limitSummary.featureEnabled && limitSummary.activeTier
                  ? t('settingsHome.planTierLeft', { tier: limitSummary.activeTier.label, date: fmtLimitDate(limitSummary.activeTier.expiresAt, locale), n: limitSummary.remaining })
                  : t('settingsHome.planFreeLeft', { n: limitSummary.remaining })}
              </div>
            </>
          ) : (
            <>
              <div className="gizku-skeleton h-2 w-full" />
              <div className="gizku-skeleton h-3 w-[170px]" />
            </>
          )}

          <div className="flex gap-2 mt-0.5">
            <button
              type="button"
              onClick={() => router.push('/main/limit')}
              className="gz-press flex-1 h-11 rounded-xl bg-brand text-white text-base font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              {t('settingsHome.requestShort')}
            </button>
            <button
              type="button"
              onClick={() => router.push('/main/limit/riwayat')}
              aria-label={t('settingsHome.usageHistory')}
              title={t('settingsHome.usageHistory')}
              className="gz-press w-11 h-11 rounded-xl border bg-surface flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              style={{ borderColor: 'var(--color-border-strong)' }}
            >
              <IconHistory size={18} color="var(--color-text-primary)" />
            </button>
          </div>
        </Card>

        {/* Telegram, password, email, masukan */}
        <Card className="overflow-hidden mb-4">
          <SettingsRow icon={<IconTelegram size={18} color="#229ED9" />} label={t('settingsHome.telegramSettings')} onClick={() => router.push('/main/settings/telegram')} />
          <SettingsRow icon={<IconLock size={18} color="var(--color-text-primary)" />} label={t('settingsHome.changePassword')} onClick={() => router.push('/main/settings/change-password')} />
          <SettingsRow icon={<IconMail size={18} color="var(--color-text-primary)" />} label={t('settingsHome.changeEmail')} onClick={() => router.push('/main/settings/change-email')} />
          <SettingsRow icon={<IconReport size={18} color="var(--color-text-primary)" />} label={t('settingsHome.sendFeedback')} onClick={() => router.push('/main/settings/feedback')} last />
        </Card>

        {/* Bahasa, tentang, keluar */}
        <Card className="overflow-hidden mb-4">
          <SettingsRow icon={<IconGlobe size={18} color="var(--color-text-primary)" />} label={t('language.settingsRowLabel')} onClick={() => router.push('/main/settings/language')} />
          <SettingsRow icon={<IconInfo size={18} color="var(--color-text-primary)" />} label={t('settingsHome.about')} onClick={() => router.push('/main/settings/about')} />
          <button
            type="button"
            onClick={() => setLogoutConfirm(true)}
            className="w-full flex items-center gap-3 px-4 py-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
          >
            <span className="w-7 h-7 rounded-full flex items-center justify-center shrink-0" style={{ background: 'var(--color-bg-danger-tint)' }}>
              <IconLogout size={15} color="var(--color-danger)" />
            </span>
            <span className="flex-1 text-md font-medium" style={{ color: 'var(--color-danger)' }}>{t('settingsHome.logout')}</span>
          </button>
        </Card>

        <div className="text-center text-2xs text-tertiary mt-2">{t('settingsHome.footer', { year: new Date().getFullYear() })}</div>
      </div>

      <Dialog
        open={logoutConfirm}
        onClose={() => setLogoutConfirm(false)}
        title={t('settingsHome.logoutConfirmTitle')}
        description={t('settingsHome.logoutConfirmDesc')}
        actions={[
          { label: t('settingsHome.confirmLogout'), variant: 'danger-outline', onClick: logout },
          { label: t('common.cancel'), variant: 'outline', onClick: () => setLogoutConfirm(false) },
        ]}
      />
    </div>
  )
}

/** Baris menu Pengaturan (sama dengan app mobile): ikon polos, label, chevron. */
function SettingsRow({ icon, label, onClick, last }: { icon: React.ReactNode; label: string; onClick: () => void; last?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center gap-3 px-4 py-4 text-left cursor-pointer hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
      style={last ? undefined : { borderBottom: '1px solid var(--color-border-default)' }}
    >
      <span className="shrink-0 flex items-center">{icon}</span>
      <span className="flex-1 min-w-0 text-md font-medium text-primary truncate">{label}</span>
      <IconChevronRight size={14} color="var(--color-text-tertiary)" />
    </button>
  )
}
