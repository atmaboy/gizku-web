import { describe, it, expect, vi } from 'vitest'
import { NextRequest } from 'next/server'

const update = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', () => ({ db: { update, select: vi.fn(), insert: vi.fn() } }))
vi.mock('@/lib/maintenance', () => ({ checkMaintenance: async () => ({ enabled: false }), maintenanceResponse: () => new Response() }))

import { POST } from '@/app/api/auth/route'

describe('reset_password lama', () => {
  it('menolak tanpa menyentuh database', async () => {
    const res = await POST(new NextRequest('http://localhost/api/auth?action=reset_password', {
      method: 'POST',
      body: JSON.stringify({ username: 'korban', newPassword: 'passwordbaru' }),
    }))
    expect(res.status).toBe(403)
    expect((await res.json()).error).toContain('support@gizku.com')
    expect(update).not.toHaveBeenCalled()
  })
})
