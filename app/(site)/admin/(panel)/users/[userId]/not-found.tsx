import { Search } from 'lucide-react'
import AdminPage from '@/components/admin/shell/AdminPage'
import { Button, Card, EmptyState } from '@/components/admin/ui'

export default function NotFound() {
  return (
    <AdminPage title="Detail User" back="/admin/users" breadcrumb={[{ label: 'Manajemen User', href: '/admin/users' }, { label: 'Tidak ditemukan' }]}>
      <Card outline="brand">
        <EmptyState icon={Search} title="User tidak ditemukan" description="Akunnya mungkin sudah dihapus permanen."
          action={<Button variant="outline" href="/admin/users">Kembali ke daftar user</Button>} />
      </Card>
    </AdminPage>
  )
}
