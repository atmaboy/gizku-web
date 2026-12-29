'use client'

import { useRouter } from 'next/navigation'
import GizkuLogo from '@/components/GizkuLogo'
import Button from '@/components/ui/Button'
import { GizkuIcon } from '@/components/GizkuIcon'
import { useTranslation } from '@/lib/i18n/LanguageContext'

export type VerifyStatus = 'success' | 'already_verified' | 'expired' | 'error'

type StatusConfig = {
  badgeBg: string
  iconColor: string
  icon: React.ReactNode
  heading: string
  body: string
  primaryLabel: string
  showSecondary: boolean
  secondaryLabel: string
}

function CheckIcon({ color }: { color: string }) {
  return <GizkuIcon name="cek" size={28} color={color} />
}

function ClockIcon({ color }: { color: string }) {
  return <GizkuIcon name="jam" size={28} color={color} />
}

function ErrorIcon({ color }: { color: string }) {
  return <GizkuIcon name="galat" size={28} color={color} />
}

export default function VerifyResult({ status }: { status: VerifyStatus }) {
  const router = useRouter()
  const { t } = useTranslation()

  const configs: Record<VerifyStatus, StatusConfig> = {
    success: {
      badgeBg: 'var(--color-bg-brand-tint)',
      iconColor: 'var(--color-text-brand)',
      icon: <CheckIcon color="var(--color-text-brand)" />,
      heading: t('verify.successTitle'),
      body: t('verify.successBody'),
      primaryLabel: t('verify.continue'),
      showSecondary: false,
      secondaryLabel: '',
    },
    already_verified: {
      badgeBg: 'var(--color-bg-brand-tint)',
      iconColor: 'var(--color-text-brand)',
      icon: <CheckIcon color="var(--color-text-brand)" />,
      heading: t('verify.alreadyTitle'),
      body: t('verify.alreadyBody'),
      primaryLabel: t('verify.continue'),
      showSecondary: false,
      secondaryLabel: '',
    },
    expired: {
      badgeBg: 'rgba(217,155,63,0.12)',
      iconColor: 'var(--color-warning)',
      icon: <ClockIcon color="var(--color-warning)" />,
      heading: t('verify.expiredTitle'),
      body: t('verify.expiredBody'),
      primaryLabel: t('verify.toLogin'),
      showSecondary: true,
      secondaryLabel: t('verify.support'),
    },
    error: {
      badgeBg: 'rgba(194,91,88,0.08)',
      iconColor: 'var(--color-danger)',
      icon: <ErrorIcon color="var(--color-danger)" />,
      heading: t('verify.errorTitle'),
      body: t('verify.errorBody'),
      primaryLabel: t('verify.retry'),
      showSecondary: true,
      secondaryLabel: t('verify.support'),
    },
  }

  const c = configs[status]

  function goPrimary() {
    if (status === 'success' || status === 'already_verified') router.push('/login')
    else if (status === 'error') window.location.reload()
    else router.push('/login')
  }

  function goSecondary() {
    window.location.href = 'mailto:support@gizku.com'
  }

  return (
    <div className="min-h-dvh bg-page flex items-center justify-center px-6 py-8">
      <div className="w-full max-w-[400px]">
        <div className="flex flex-col items-center gap-2 mb-7">
          <GizkuLogo size={44} />
          <div className="text-xl font-semibold text-primary tracking-tight">{t('common.appName')}</div>
        </div>

        <div
          className="w-full bg-surface rounded-2xl px-8 py-10 box-border flex flex-col items-center text-center"
          style={{ boxShadow: 'var(--shadow-hairline), var(--shadow-sm)' }}
        >
          <div
            className="w-[72px] h-[72px] rounded-full flex items-center justify-center mb-5"
            style={{ background: c.badgeBg }}
          >
            {c.icon}
          </div>

          <div className="text-xl font-semibold text-primary mb-2">{c.heading}</div>
          <div className="text-sm text-secondary leading-normal mb-7 max-w-[320px]">{c.body}</div>

          <div className="w-full flex flex-col items-center gap-3.5">
            <Button onClick={goPrimary}>{c.primaryLabel}</Button>
            {c.showSecondary && (
              <a
                href="mailto:support@gizku.com"
                onClick={e => { e.preventDefault(); goSecondary() }}
                className="text-sm font-medium text-link no-underline"
              >
                {c.secondaryLabel}
              </a>
            )}
          </div>
        </div>

        <div className="text-center text-2xs text-tertiary mt-5">{t('common.footer')}</div>
      </div>
    </div>
  )
}
