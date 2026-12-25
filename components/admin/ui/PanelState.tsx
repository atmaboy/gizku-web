'use client'
import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { RotateCcw, WifiOff, type LucideIcon } from 'lucide-react'
import Button from './Button'

/** Piring berputar: tanda memuat di backoffice. */
export function LoadingPanel({ label }: { label: string }) {
  return (
    <div role="status" className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <span aria-hidden className="relative w-12 h-12">
        <span className="absolute inset-0 rounded-full border-4 border-muted border-t-brand animate-spin motion-reduce:animate-none" />
        <span className="absolute inset-[11px] rounded-full" style={{ background: 'conic-gradient(var(--orange-300) 0 35%, var(--lemon-500) 0 65%, var(--grey-200) 0)' }} />
      </span>
      <p className="text-base text-secondary">{label}</p>
    </div>
  )
}

/** Satu bagian gagal dimuat. Tombolnya memuat ulang data halaman tanpa reload penuh. */
export function ErrorPanel({ title, body, onRetry, icon: Icon = WifiOff }: {
  title: string; body?: string; onRetry?: () => void; icon?: LucideIcon
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <div role="alert" className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <span aria-hidden className="w-11 h-11 rounded-full bg-danger-tint text-danger-text flex items-center justify-center"><Icon size={20} /></span>
      <p className="text-md font-semibold text-primary">{title}</p>
      {body && <p className="text-sm text-secondary">{body}</p>}
      <Button variant="outline" size="sm" icon={RotateCcw} disabled={pending} onClick={onRetry ?? (() => start(() => router.refresh()))} className="mt-1">
        {pending ? 'Memuat...' : 'Coba lagi'}
      </Button>
    </div>
  )
}
