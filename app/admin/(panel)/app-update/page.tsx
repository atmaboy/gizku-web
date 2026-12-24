import AdminPage from '@/components/admin/shell/AdminPage'
import AppUpdateView from '@/components/admin/app-update/AppUpdateView'

export default function AppUpdatePage() {
  return (
    <AdminPage title="Update Aplikasi" breadcrumb={[{ label: 'Sistem' }, { label: 'Update Aplikasi' }]}>
      <AppUpdateView />
    </AdminPage>
  )
}
