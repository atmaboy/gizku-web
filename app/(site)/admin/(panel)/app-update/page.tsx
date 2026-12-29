import AdminPage from '@/components/admin/shell/AdminPage'
import AppUpdateView from '@/components/admin/app-update/AppUpdateView'

export default function AppUpdatePage() {
  return (
    <AdminPage title="Update aplikasi" breadcrumb={[{ label: 'Sistem' }, { label: 'Update aplikasi' }]}>
      <AppUpdateView />
    </AdminPage>
  )
}
