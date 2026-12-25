'use client'
import GizkuLogo from '@/components/GizkuLogo'
import EmailPreview from '@/components/admin/blast/EmailPreview'
import { TelegramBodyPreview } from '@/components/admin/blast/BlastBodyPreview'
import { Card } from '@/components/admin/ui'
import { cn } from '@/lib/utils'
import { useMemo } from 'react'
import { PagePreview } from '@/components/admin/blast/editor/BlockView'
import { toEmailBlock } from '@/components/admin/blast/editor/model'
import AppScreenMock, { screenName } from './AppScreenMock'
import { InfoTip } from './parts'
import type { BlastForm } from './useBlastForm'

const label = 'text-xs font-semibold text-secondary mb-1.5'

function PushPreview({ f }: { f: BlastForm }) {
  // Mengikuti tab bahasa di langkah Pesan; EN yang belum lengkap jatuh ke Indonesia.
  const useEn = f.langTab === 'en' && !!f.titleEn.trim() && !!f.bodyEn.trim()
  const title = (useEn ? f.titleEn : f.title) || 'Judul notifikasi'
  const body = (useEn ? f.bodyEn : f.body) || 'Isi pesan akan tampil di sini seperti yang dilihat user.'
  const avatar = f.iconMode === 'custom' && f.iconUrl
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={f.iconUrl} alt="" className="w-10 h-10 rounded-full object-cover shrink-0" />
    : <GizkuLogo size={40} className="shrink-0" />
  const host = f.urlCheck?.ok ? f.urlCheck.host : 'Tautan web'

  return (
    <div className="flex flex-col gap-4">
      {f.langTab === 'en' && !useEn && <p className="text-xs text-secondary">Versi English belum lengkap: user English menerima versi Indonesia.</p>}
      <div>
        <p className={label}>Banner di HP</p>
        {f.delivery === 'silent' ? (
          <p className="rounded-md border border-dashed border-border-strong px-3 py-4 text-sm text-secondary text-center">Mode senyap: tidak ada banner push.</p>
        ) : (
          <div className="rounded-lg bg-toast p-3">
            <p className="text-[11px] text-white/80 mb-1">Gizku · sekarang</p>
            <div className="flex gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-bold text-white break-words">{title}</p>
                <p className="text-xs text-white/85 leading-relaxed line-clamp-3 break-words">{body}</p>
              </div>
              {avatar}
            </div>
            {f.bannerUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img src={f.bannerUrl} alt="" className="mt-2.5 w-full aspect-[2/1] object-cover rounded-sm" />}
          </div>
        )}
      </div>
      <div>
        <p className={label}>Halaman Notifikasi</p>
        <div className="flex gap-3 rounded-md border border-border bg-success-tint p-3">
          {avatar}
          <div className="min-w-0 flex-1">
            <p className="flex items-start gap-2">
              <span className="flex-1 text-sm font-semibold text-primary break-words line-clamp-2">{title}</span>
              <span className="text-xs text-secondary shrink-0">14.32</span>
            </p>
            <p className="text-[13px] text-secondary leading-snug line-clamp-3 break-words mt-0.5">{body}</p>
          </div>
        </div>
      </div>
      <div>
        <p className={cn(label, 'flex justify-between gap-2')}>
          <span>Saat diketuk</span>
          <span className="text-primary truncate">{f.linkType === 'detail' ? 'Detail notifikasi' : f.linkType === 'screen' ? screenName(f.screenKey) : host}</span>
        </p>
        <div aria-hidden className="mx-auto w-[220px] h-[230px] overflow-hidden rounded-t-[28px] border-[3px] border-b-0 border-ink-900 bg-surface px-3 pt-4">
          {f.linkType === 'detail' && f.pageBlocks.length > 0 && (
            // Diperkecil dari lebar app 390 px supaya pas di bingkai pratinjau.
            <div className="-mx-3 -mt-4 w-[390px] origin-top-left" style={{ transform: 'scale(0.5487)' }}>
              <p className="text-base font-bold text-center border-b border-border py-4">Notifikasi</p>
              <PagePreview blocks={f.pageBlocks} date="Hari ini, 14.32" icon={f.iconMode === 'custom' ? f.iconUrl : null} />
            </div>
          )}
          {f.linkType === 'detail' && !f.pageBlocks.length && <>
            <p className="text-xs font-semibold text-center border-b border-border pb-2">Notifikasi</p>
            <p className="text-sm font-bold text-primary mt-2.5 line-clamp-3 break-words">{title}</p>
            <p className="text-[11px] text-secondary">Hari ini, 14.32</p>
            <p className="text-xs text-ink-900 mt-2 line-clamp-6 break-words">{body}</p>
          </>}
          {f.linkType === 'screen' && <AppScreenMock screen={f.screenKey} />}
          {f.linkType === 'url' && <>
            <p className="text-xs font-semibold text-center border-b border-border pb-2 truncate">{host}</p>
            <p className="text-xs text-secondary mt-3 break-all">{f.linkUrl || 'https://'}</p>
          </>}
        </div>
      </div>
    </div>
  )
}

function MailPreview({ f }: { f: BlastForm }) {
  const blocks = useMemo(() => (f.emailBlocks.length ? f.emailBlocks.map(toEmailBlock) : null), [f.emailBlocks])
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className={label}>Di kotak masuk</p>
        <div className="rounded-md border border-border px-3.5 py-2.5">
          <p className="text-sm font-bold text-primary">{f.selectedSender.label}</p>
          <p className="text-sm text-ink-900 truncate">{f.title || 'Subjek email'}</p>
        </div>
      </div>
      <div>
        <p className={label}>Isi email</p>
        <EmailPreview subject={f.title} body="" sender={f.fromAddress} blocks={blocks} />
      </div>
    </div>
  )
}

export default function BlastPreview({ f }: { f: BlastForm }) {
  if (f.isPush) return <PushPreview f={f} />
  if (f.isTelegram) {
    return (
      <div className="rounded-md bg-tgc-50 p-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-primary mb-2"><GizkuLogo size={28} className="rounded-full" />Gizku Bot</p>
        <div className="max-w-[90%] rounded-md rounded-tl-xs bg-surface px-3 py-2.5 overflow-hidden text-[13.5px] text-ink-900 leading-relaxed">
          <TelegramBodyPreview text={f.body} />
          <p className="text-[11px] text-secondary text-right mt-1">14.32</p>
        </div>
      </div>
    )
  }
  return <MailPreview f={f} />
}

export function RecipientCard({ f }: { f: BlastForm }) {
  const e = f.estimate
  const total = f.dupActive ? f.dupCount : f.targetType === 'all' || f.isEmail ? e?.targeted ?? 0 : f.usernames.length
  // Pembagian banner hanya berarti untuk push: berdasarkan jumlah token per platform dari server.
  const parts = f.isPush && !f.dupActive && e ? (() => {
    const silent = f.delivery === 'silent'
    const android = silent ? 0 : e.platforms.android
    const ios = silent ? 0 : e.platforms.ios
    const inboxOnly = Math.max(0, (e.inbox ?? e.targeted) - (silent ? 0 : e.reachable))
    return [
      { label: 'Banner di Android', value: android, color: 'bg-brand' },
      { label: 'Banner di iOS', value: ios, color: 'bg-fat' },
      { label: 'Halaman Notifikasi saja', value: inboxOnly, color: 'bg-carbs' },
    ]
  })() : null
  const sum = parts ? Math.max(1, parts.reduce((a, p) => a + p.value, 0)) : 1

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-x-1">
        <h2 className="text-md font-semibold text-primary">Penerima</h2>
        <InfoTip label="penerima">
          {f.isPush ? `Banner dikirim lewat FCM (${e?.providers?.fcm ?? 0} token) dan Expo (${e?.providers?.expo ?? 0} token). User tanpa push token tetap menerimanya di halaman Notifikasi.`
            : f.isTelegram ? 'Dikirim lewat Bot Gizku di Telegram.' : `Dikirim lewat Resend, dari ${f.selectedSender.address}.`}
        </InfoTip>
        <span className="ml-auto order-last text-2xl font-bold text-primary tabular-nums leading-none">{total ?? '…'}</span>
      </div>
      {parts && <>
        <div aria-hidden className="flex gap-0.5 h-1.5 rounded-pill overflow-hidden bg-muted mt-3">
          {parts.map(p => p.value > 0 && <span key={p.label} className={p.color} style={{ width: `${(p.value / sum) * 100}%` }} />)}
        </div>
        <ul className="list-none m-0 p-0 mt-2.5 flex flex-col gap-1.5">
          {parts.map(p => (
            <li key={p.label} className="flex items-center gap-2 text-sm">
              <span aria-hidden className={cn('w-2 h-2 rounded-[2px]', p.color)} />
              <span className="flex-1 text-ink-900">{p.label}</span>
              <span className="font-semibold tabular-nums">{p.value}</span>
            </li>
          ))}
        </ul>
      </>}
    </Card>
  )
}
