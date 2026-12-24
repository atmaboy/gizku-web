import {
  LayoutGrid, Users, Crown, History, Gauge, MessageSquare, Bell, Target, Send, Globe, Settings, Rocket, ShieldCheck, Smartphone, type LucideIcon,
} from 'lucide-react'
import type { AdminNavCounts } from '@/lib/adminCounts'

export type NavEntry =
  | { type: 'item'; label: string; icon: LucideIcon; href: string; badge?: keyof AdminNavCounts; exclude?: string }
  | { type: 'header'; label: string }
  | { type: 'tree'; label: string; icon: LucideIcon; children: { label: string; href: string; exclude?: string }[] }

export const ADMIN_NAV: NavEntry[] = [
  { type: 'item',   label: 'Dashboard',          icon: LayoutGrid,    href: '/admin' },
  { type: 'header', label: 'Pengguna' },
  { type: 'item',   label: 'Manajemen User',     icon: Users,         href: '/admin/users' },
  { type: 'item',   label: 'Riwayat Analisa',    icon: History,       href: '/admin/riwayat' },
  { type: 'item',   label: 'Request Limit',      icon: Gauge,         href: '/admin/limit',   badge: 'pendingLimit' },
  { type: 'item',   label: 'Goals & Tracker',    icon: Target,        href: '/admin/goals' },
  { type: 'item',   label: 'Paket Premium',      icon: Crown,         href: '/admin/premium', exclude: '/admin/premium/requests' },
  { type: 'item',   label: 'Permintaan Paket',   icon: ShieldCheck,   href: '/admin/premium/requests', badge: 'planRequests' },
  { type: 'header', label: 'Komunikasi' },
  { type: 'item',   label: 'Laporan & Helpdesk', icon: MessageSquare, href: '/admin/reports', badge: 'openReports' },
  { type: 'tree',   label: 'Blast Notifikasi',   icon: Bell, children: [
      { label: 'Riwayat & Buat Blast', href: '/admin/blast', exclude: '/admin/blast/whitelist' },
      { label: 'Whitelist Domain',     href: '/admin/blast/whitelist' } ] },
  { type: 'item',   label: 'Telegram Bot',       icon: Send,          href: '/admin/telegram' },
  { type: 'header', label: 'Konten Website' },
  { type: 'tree',   label: 'Halaman Publik',     icon: Globe, children: [
      { label: 'Landing Page',  href: '/admin/landing' },
      { label: 'Dokumen Legal', href: '/admin/legal' } ] },
  { type: 'header', label: 'Sistem' },
  { type: 'item',   label: 'Rilis & Fitur',      icon: Rocket,        href: '/admin/releases' },
  { type: 'item',   label: 'Update Aplikasi',    icon: Smartphone,    href: '/admin/app-update' },
  { type: 'item',   label: 'Pengaturan',         icon: Settings,      href: '/admin/config' },
]

/** Environment label for the sidebar footer — same source as StagingBanner. */
export function getEnvInfo(): { label: string; tone: 'production' | 'staging' } | null {
  const env = process.env.NEXT_PUBLIC_APP_ENV
  if (env === 'staging' || env === 'preview') {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
    const ref = process.env.NEXT_PUBLIC_INFRA_LABEL ?? url.match(/https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1]
    return { label: ref ? `Staging · ${ref}` : 'Staging', tone: 'staging' }
  }
  if (env === 'production') return { label: 'Production', tone: 'production' }
  return null
}

export async function adminLogout() {
  try { await fetch('/api/admin?action=logout', { method: 'POST' }) } catch { /* cookie is cleared client-side below anyway */ }
  document.cookie = 'nl_admin_token=; path=/; max-age=0'
}
