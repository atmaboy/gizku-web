'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import ScreenHeader from '@/components/ui/ScreenHeader'
import Button from '@/components/ui/Button'
import { IconGauge, IconTrendingUp } from '@/components/ui/icons'
import { useTranslation } from '@/lib/i18n/LanguageContext'

type LimitRequestListItem = {
  id: string
  tierLabel: string
  addPerDay: number
  totalPerDay: number
  price: number
  uniqueCode: number
  totalTransfer: number
  status: 'pending' | 'approved' | 'rejected'
  submittedAt: string
  decidedAt: string | null
}

const STATUS_COLOR: Record<LimitRequestListItem['status'], string> = {
  pending: 'var(--color-text-warning, var(--color-warning))',
  approved: 'var(--color-success)',
  rejected: 'var(--color-text-danger)',
}
const STATUS_BG: Record<LimitRequestListItem['status'], string> = {
  pending: 'var(--color-bg-warning-tint)',
  approved: 'var(--color-bg-success-tint)',
  rejected: 'var(--color-bg-danger-tint)',
}

function authHeaders() {
  return { Authorization: `Bearer ${localStorage.getItem('nl_token') || ''}` }
}

function fmtDate(iso: string, locale: string) {
  return new Date(iso).toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' })
}
function fmtRupiah(n: number) {
  return n.toLocaleString('id-ID')
}

export default function LimitListPage() {
  const router = useRouter()
  const { t, language } = useTranslation()
  const locale = language === 'en' ? 'en-US' : 'id-ID'
  const [loading, setLoading] = useState(true)
  const [featureEnabled, setFeatureEnabled] = useState<boolean | null>(null)
  const [items, setItems] = useState<LimitRequestListItem[]>([])

  const STATUS_LABEL: Record<LimitRequestListItem['status'], string> = {
    pending: t('limitFormat.statusPending'),
    approved: t('limitFormat.statusApproved'),
    rejected: t('limitFormat.statusRejected'),
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      try {
        const [cfgRes, reqRes] = await Promise.all([
          fetch('/api/limit?action=config', { headers: authHeaders(), cache: 'no-store' }),
          fetch('/api/limit?action=requests', { headers: authHeaders(), cache: 'no-store' }),
        ])
        if (cfgRes.status === 401 || reqRes.status === 401) { router.replace('/login'); return }
        const cfg = cfgRes.ok ? await cfgRes.json() : null
        const reqs = reqRes.ok ? await reqRes.json() : []
        if (!cancelled) {
          setFeatureEnabled(cfg?.featureEnabled ?? false)
          setItems(Array.isArray(reqs) ? reqs : [])
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [router])

  return (
    <div className="flex flex-col min-h-0 flex-1">
      <ScreenHeader
        title={t('limitList.title')}
        onBack={() => router.back()}
        action={featureEnabled ? (
          <button type="button" onClick={() => router.push('/main/limit/new')} className="min-h-[44px] text-sm font-semibold text-link whitespace-nowrap cursor-pointer">
            {t('limitList.addNew')}
          </button>
        ) : undefined}
      />

      <div className="flex-1 overflow-auto px-4 pt-4 pb-10">
        {loading && (
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map(i => <div key={i} className="gizku-skeleton h-20" />)}
          </div>
        )}

        {!loading && featureEnabled === false && (
          <div className="flex flex-col items-center text-center py-16 px-6 gap-2">
            <IconGauge size={40} color="var(--color-text-tertiary)" strokeWidth={1.5} />
            <div className="text-lg font-semibold text-primary">{t('limitList.comingSoonTitle')}</div>
            <div className="text-sm text-secondary leading-normal max-w-[260px]">
              {t('limitList.comingSoonBody')}
            </div>
          </div>
        )}

        {!loading && featureEnabled && items.length === 0 && (
          <div className="flex flex-col items-center text-center py-16 px-6 gap-2">
            <IconTrendingUp size={40} color="var(--color-text-link)" />
            <div className="text-lg font-semibold text-primary">{t('limitList.emptyTitle')}</div>
            <div className="text-sm text-secondary leading-normal max-w-[260px]">
              {t('limitList.emptyBody')}
            </div>
            <Button variant="outline" size="md" fullWidth={false} className="mt-3" onClick={() => router.push('/main/limit/new')}>
              {t('limitList.requestButton')}
            </Button>
          </div>
        )}

        {!loading && featureEnabled && items.length > 0 && (
          <div className="flex flex-col gap-2.5">
            {items.map(item => (
              <button
                key={item.id}
                type="button"
                className="w-full text-left bg-surface rounded-xl shadow-hairline p-3.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                onClick={() => router.push(`/main/limit/${item.id}`)}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span
                    className="inline-flex items-center rounded-pill px-2.5 py-1 text-xs font-semibold"
                    style={{ background: STATUS_BG[item.status], color: STATUS_COLOR[item.status] }}
                  >
                    {STATUS_LABEL[item.status]}
                  </span>
                </div>
                <div className="text-base font-medium text-primary">
                  {item.tierLabel} · {t('limitList.perDay', { count: item.totalPerDay })}
                </div>
                <div className="text-xs text-secondary mt-0.5">
                  {t('limitList.submittedOn', { date: fmtDate(item.submittedAt, locale), amount: fmtRupiah(item.totalTransfer) })}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
