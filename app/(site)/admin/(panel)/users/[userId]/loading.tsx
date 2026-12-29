import AdminPage from '@/components/admin/shell/AdminPage'
import { Card, LoadingPanel } from '@/components/admin/ui'

export default function Loading() {
  return (
    <AdminPage title="Detail user" back="/admin/users" breadcrumb={[{ label: 'Manajemen user', href: '/admin/users' }, { label: 'Memuat...' }]}>
      <Card outline="brand"><LoadingPanel label="Memuat detail user..." /></Card>
    </AdminPage>
  )
}
