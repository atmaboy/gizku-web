import { db } from '@/lib/db'
import { users, meals, dailyUsage } from '@/drizzle/schema'
import { liveMeal } from '@/lib/mealQuery'
import { getGlobalLimit } from '@/lib/admin'
import { fmtDate, fmtDateTime, fmtNum, todayISO } from '@/lib/utils'
import { eq, and, count, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { History } from 'lucide-react'
import { getDeviceInfo, deviceLabel, lastActivity, activeToken, platformName, emptyInfo, appClientLabel } from '@/lib/userDevices'
import { webClientLabel } from '@/lib/webClient'
import MaskedValue from '@/components/admin/MaskedValue'
import PremiumControls from '@/components/admin/PremiumControls'
import AccountSettings from '@/components/admin/user-detail/AccountSettings'
import DevicesCard, { type ClientView, type DeviceView } from '@/components/admin/user-detail/DevicesCard'
import ToggleActiveButton from '@/components/admin/user-detail/ToggleActiveButton'
import { getGoalsConfig } from '@/lib/goalsConfig.server'
import { resolveGoal, isPremiumNow } from '@/lib/goals.server'
import { getUserPremiumInfo } from '@/lib/goalsStats.server'
import { ageOn } from '@/lib/akg'
import AdminPage from '@/components/admin/shell/AdminPage'
import { Alert, Avatar, Badge, Button, Card, ErrorPanel, KeyValue, Progress } from '@/components/admin/ui'
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Tiap kartu mengambil datanya sendiri; yang gagal tidak menjatuhkan halaman. */
async function safe<T>(bagian: string, fn: () => Promise<T>): Promise<T | null> {
  try { return await fn() } catch (e) {
    console.error(`[admin/users/detail] ${bagian}`, e)
    return null
  }
}

const muted = (text: string) => <span className="text-secondary font-normal">{text}</span>

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="md:px-4 md:first:pl-0 md:border-l md:first:border-l-0 border-border min-w-0">
      <p className="text-xs text-secondary">{label}</p>
      <p className="text-xl font-bold text-primary tabular-nums leading-tight mt-0.5">{children}</p>
    </div>
  )
}

export default async function UserDetailPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params
  if (!UUID.test(userId)) notFound()

  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  if (!user) notFound()

  const crumbs = [{ label: 'Manajemen user', href: '/admin/users' }, { label: `@${user.username}` }]

  if (user.deletedAt) {
    return (
      <AdminPage title="Detail user" back="/admin/users" breadcrumb={crumbs}>
        <Alert variant="warning" title={`User meminta hapus akun pada ${fmtDateTime(user.deletedAt)}.`}>
          Data pribadinya sudah dihapus dan akunnya tidak bisa dipakai lagi.
        </Alert>
        <Card outline="brand">
          <div className="flex items-center gap-4">
            <Avatar name={user.username} size={56} />
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2">
                <span className="text-xl font-semibold text-primary break-all">@{user.username}</span>
                <Badge variant="honeysoft" size="sm">Minta hapus</Badge>
              </p>
              <p className="text-sm text-secondary">Email sudah dihapus</p>
            </div>
          </div>
        </Card>
        <Card title="Yang masih disimpan">
          <KeyValue dense items={[
            { label: 'Bergabung', value: fmtDateTime(user.createdAt) },
            { label: 'Minta hapus', value: fmtDateTime(user.deletedAt) },
            { label: 'Catatan pembayaran', value: 'Tetap tersimpan' },
          ]} />
        </Card>
      </AdminPage>
    )
  }

  const today = todayISO()
  const globalLimit = (await safe('limit global', getGlobalLimit)) ?? 5
  const mealStats = await safe('jumlah meal', async () => {
    const [[m], [u]] = await Promise.all([
      db.select({ cnt: count() }).from(meals).where(and(eq(meals.userId, userId), liveMeal)),
      db.select({ cnt: sql<number>`coalesce(sum(${dailyUsage.count}), 0)` }).from(dailyUsage)
        .where(sql`${dailyUsage.userId} = ${userId} AND ${dailyUsage.date} = ${today}`),
    ])
    return { total: Number(m.cnt ?? 0), today: Number(u.cnt ?? 0) }
  })
  const devInfo = (await getDeviceInfo([userId])).get(userId) ?? emptyInfo()
  const lastActive = lastActivity(user.lastLoginAt, devInfo)
  const goal = await safe('target', async () => {
    const cfg = await getGoalsConfig()
    return { ...(await resolveGoal(userId, cfg)), def: cfg.macroDefault }
  })
  const premiumInfo = await safe('premium', () => getUserPremiumInfo(userId))

  const premium = isPremiumNow(user.premiumUntil)
  const age = user.birthDate ? ageOn(user.birthDate) : null
  const birthLabel = user.birthDate
    ? `${user.birthDate.split('-').reverse().join('/')}${age !== null ? ` (${age} tahun)` : ''}`
    : null

  const devices: DeviceView[] = devInfo.deviceGroups.map(g => {
    const tok = activeToken(g)
    return {
      deviceId: g.deviceId,
      label: tok ? deviceLabel(tok) : platformName(g.platform),
      version: g.appVersion,
      build: g.appBuild,
      active: !!tok,
      language: tok ? (tok.language === 'en' ? 'English' : 'Indonesia') : null,
      firstSeen: fmtDateTime(g.firstSeenAt),
      lastSeen: fmtDateTime(g.lastSeenAt),
      used: tok ? `Sejak ${fmtDate(g.firstSeenAt)}` : `${fmtDate(g.firstSeenAt)} sampai ${fmtDate(g.lastSeenAt)}`,
    }
  })
  const clients: ClientView[] = devInfo.appClients.map(c => ({
    key: `${c.platform}-${c.appVersion}`,
    label: appClientLabel(c),
    build: c.appBuild,
    used: `${fmtDate(c.firstSeenAt)} sampai ${fmtDate(c.lastSeenAt)}`,
  }))

  const passwordNote = user.passwordChangedAt
    ? `Terakhir diubah ${fmtDateTime(user.passwordChangedAt)} oleh ${user.passwordChangedBy === 'admin' ? `admin${user.adminResetBy ? ` (${user.adminResetBy})` : ''}` : 'user sendiri'}.`
    : 'Belum pernah diubah.'
  const macroMax = goal ? Math.max(goal.protein, goal.carbs, goal.fat, 1) : 1

  return (
    <AdminPage title="Detail user" back="/admin/users" breadcrumb={crumbs}>
      <Card outline="brand">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={user.username} size={56} />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2">
              <span className="text-xl font-semibold text-primary break-all">@{user.username}</span>
              {user.isActive ? <Badge variant="success" size="sm">Aktif</Badge> : <Badge variant="secondary" size="sm">Nonaktif</Badge>}
              {premium && <Badge variant="honeysoft" size="sm">Premium</Badge>}
            </p>
            <p className="flex flex-wrap items-center gap-2 text-sm text-secondary">
              {user.email
                ? <><span className="break-all">{user.email}</span>{user.emailVerifiedAt ? <Badge variant="soft" size="sm">Terverifikasi</Badge> : <Badge variant="honeysoft" size="sm">Belum diverifikasi</Badge>}</>
                : 'Belum ada email'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 max-md:w-full max-md:flex-col">
            <ToggleActiveButton userId={user.id} username={user.username} isActive={user.isActive} dailyLimit={user.dailyLimit} />
            <Button icon={History} href={`/admin/riwayat/${user.id}?from=detail`}>Lihat riwayat</Button>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-y-3 mt-4">
          <Stat label="Total meal">{mealStats ? fmtNum(mealStats.total) : muted('Gagal dimuat')}</Stat>
          <Stat label="Meal hari ini">{mealStats ? fmtNum(mealStats.today) : muted('Gagal dimuat')}</Stat>
          <Stat label="Limit harian">
            {user.dailyLimit ?? globalLimit} <span className="text-sm font-normal text-secondary">foto{user.dailyLimit == null ? ', ikut global' : ', limit khusus'}</span>
          </Stat>
          <Stat label="Aktif terakhir">{lastActive ? <span className="text-lg">{fmtDateTime(lastActive)}</span> : <span className="text-base font-normal text-secondary">Belum ada aktivitas</span>}</Stat>
        </div>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 max-lg:gap-4 items-start">
        <Card title="Profil">
          <KeyValue dense items={[
            { label: 'Bergabung', value: fmtDateTime(user.createdAt) },
            { label: 'Login terakhir', value: user.lastLoginAt ? fmtDateTime(user.lastLoginAt) : muted('Belum pernah') },
            { label: 'Gender', value: user.gender ? <MaskedValue value={user.gender === 'm' ? 'Laki-laki' : 'Perempuan'} mask="••••••••" label="gender" /> : muted('Belum diisi') },
            { label: 'Tanggal lahir', value: birthLabel ? <MaskedValue value={birthLabel} mask="••/••/••••" label="tanggal lahir" /> : muted('Belum diisi') },
            { label: 'Closed beta Android', value: user.betaOptinAndroid ? `Ikut${user.betaOptinAndroidAt ? `, ${fmtDate(user.betaOptinAndroidAt)}` : ''}` : 'Tidak ikut' },
          ]} />
          <details className="mt-2">
            <summary className="text-sm text-link cursor-pointer select-none">Dari mana data closed beta?</summary>
            <p className="text-sm text-secondary mt-1">Dari persetujuan user saat registrasi, dipakai untuk mendaftarkan email ke Google Play Console.</p>
          </details>
        </Card>

        <DevicesCard username={user.username} devices={devices} clients={clients} mealPlatforms={devInfo.mealPlatforms.map(platformName)} web={devInfo.webClients.map(w => webClientLabel(w.os, w.browser))} />

        <Card title="Premium" tools={premium ? <Badge variant="honeysoft" size="sm">Aktif</Badge> : <Badge variant="light" size="sm">Belum Premium</Badge>}>
          {premium && user.premiumUntil && <p className="text-xl font-bold text-primary mb-2">s/d {fmtDateTime(user.premiumUntil)}</p>}
          {!premiumInfo ? <p className="text-sm text-secondary">Riwayat ajakan Premium gagal dimuat.</p> : (
            <KeyValue dense items={[
              ...(premiumInfo.remindAt ? [{ label: 'Minta diingatkan', value: fmtDateTime(premiumInfo.remindAt) }] : []),
              ...(premiumInfo.remindSource ? [{ label: 'Sumber', value: premiumInfo.remindSource }] : []),
              ...(premiumInfo.cta7d > 0 ? [{ label: 'Klik ajakan Premium, 7 hari', value: `${premiumInfo.cta7d}×` }] : []),
            ]} />
          )}
          <PremiumControls userId={user.id} username={user.username} active={premium} />
        </Card>

        <Card title="Target harian" tools={goal ? (goal.source === 'user' ? <Badge variant="soft" size="sm">Diset user</Badge> : <Badge variant="light" size="sm">Bawaan</Badge>) : undefined}>
          {!goal ? <ErrorPanel title="Target gagal dimuat" body="Bagian lain tetap bisa dipakai." /> : <>
            <p className="text-2xl font-bold text-primary tabular-nums">{fmtNum(goal.kcal)} <span className="text-sm font-normal text-secondary">kkal</span></p>
            {[
              { l: 'Protein', g: goal.protein, c: 'rose' as const },
              { l: 'Karbo', g: goal.carbs, c: 'honey' as const },
              { l: 'Lemak', g: goal.fat, c: 'clay' as const },
            ].map(m => (
              <div key={m.l} className="mt-2">
                <p className="flex justify-between text-sm"><span className="text-secondary">{m.l}</span><span className="font-semibold tabular-nums">{m.g} g</span></p>
                <Progress value={(m.g / macroMax) * 100} tone={m.c} height={6} label={m.l} className={m.l === 'Protein' ? '[&>div]:!bg-protein' : m.l === 'Lemak' ? '[&>div]:!bg-fat' : '[&>div]:!bg-carbs'} />
              </div>
            ))}
            <p className="text-xs text-secondary mt-3">
              {goal.macroSource === 'user'
                ? 'Makro diatur sendiri lewat tab Makro (Premium).'
                : `Makro memakai pembagian bawaan ${goal.def.proteinPct} / ${goal.def.carbsPct} / ${goal.def.fatPct}% dari target kalori.`}
            </p>
          </>}
        </Card>
      </div>

      <AccountSettings
        userId={user.id}
        username={user.username}
        isActive={user.isActive}
        dailyLimit={user.dailyLimit}
        globalLimit={globalLimit}
        mustChangePassword={!!user.mustChangePassword}
        passwordNote={passwordNote}
        emailBlast={user.email ? { stoppedLabel: user.emailBlastStoppedAt ? fmtDate(user.emailBlastStoppedAt) : null } : null}
      />
    </AdminPage>
  )
}
