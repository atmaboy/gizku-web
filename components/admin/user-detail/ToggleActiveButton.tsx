'use client'
import { Button } from '@/components/admin/ui'
import { useAdminAction } from './useAdminAction'

export default function ToggleActiveButton({ userId, username, isActive, dailyLimit }: {
  userId: string; username: string; isActive: boolean; dailyLimit: number | null
}) {
  const { ask, run, modal } = useAdminAction()
  return (
    <>
      <Button
        variant={isActive ? 'outline-warning' : 'outline-primary'}
        onClick={() => ask({
          title: isActive ? `Nonaktifkan @${username}?` : `Aktifkan @${username}?`,
          message: isActive ? 'User tidak akan bisa login sampai diaktifkan kembali.' : 'User akan bisa login kembali seperti biasa.',
          confirmLabel: isActive ? 'Nonaktifkan' : 'Aktifkan',
          severity: isActive ? 'orange' : 'green',
          onConfirm: adminPassword => run('update_user', { userId, dailyLimit, isActive: !isActive, adminPassword }),
        })}
      >
        {isActive ? 'Nonaktifkan user' : 'Aktifkan user'}
      </Button>
      {modal}
    </>
  )
}
