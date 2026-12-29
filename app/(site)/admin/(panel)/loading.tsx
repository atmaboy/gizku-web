'use client'
import { usePathname } from 'next/navigation'
import { Card, LoadingPanel } from '@/components/admin/ui'

export default function Loading() {
  const dashboard = usePathname() === '/admin'
  return (
    <div className="p-4 md:p-6">
      <Card><LoadingPanel label={dashboard ? 'Memuat dashboard...' : 'Memuat halaman...'} /></Card>
    </div>
  )
}
