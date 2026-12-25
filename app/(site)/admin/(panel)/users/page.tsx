import { db } from '@/lib/db'
import { users, dailyUsage } from '@/drizzle/schema'
import { getGlobalLimit } from '@/lib/admin'
import { fmtDateTime, fmtNum, todayISO } from '@/lib/utils'
import { and, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm'
import { Lock, Search, Users as UsersIcon, UserX } from 'lucide-react'
import { likePattern, searchTerm } from '@/lib/userSearch'
import { UserSearchInput, UserSearchProvider, UserSearchResults } from '@/components/admin/UserSearch'
import { getLastActiveMap } from '@/lib/userDevices'
import UserListActions from '@/components/admin/UserListActions'
import PageSizeSelect from '@/components/admin/PageSizeSelect'
import AdminPage from '@/components/admin/shell/AdminPage'
import { Alert, Avatar, Badge, Button, Card, DataTable, EmptyState, ErrorPanel, Pagination, TrackedLink } from '@/components/admin/ui'
export const dynamic = 'force-dynamic'

const PAGE_SIZES = [5, 10, 20, 50]
const DEFAULT_PAGE_SIZE = 5

function MustChangeLock() {
  return (
    <span title="User wajib ganti password saat login berikutnya" className="text-warning-text inline-flex">
      <Lock size={13} aria-hidden />
      <span className="sr-only">Wajib ganti password</span>
    </span>
  )
}

function StatusBadge({ active, deleted }: { active: boolean; deleted: boolean }) {
  if (deleted) return <Badge variant="honeysoft" size="sm">Minta hapus</Badge>
  return active ? <Badge variant="success" size="sm">Aktif</Badge> : <Badge variant="secondary" size="sm">Nonaktif</Badge>
}

/** Tandai bagian yang cocok dengan pencarian. */
function Mark({ text, term }: { text: string; term: string }) {
  const i = term ? text.toLowerCase().indexOf(term.toLowerCase()) : -1
  if (i < 0) return <>{text}</>
  return <>{text.slice(0, i)}<mark className="bg-accent text-accent-on rounded-xs">{text.slice(i, i + term.length)}</mark>{text.slice(i + term.length)}</>
}

/** Email hanya ditampilkan kalau dialah yang cocok (bukan username). */
function EmailMatch({ user, term }: { user: { username: string; email: string | null }; term: string }) {
  if (!term || !user.email || user.username.toLowerCase().includes(term.toLowerCase())) return null
  return <span className="block text-xs text-secondary break-all"><Mark text={user.email} term={term} /></span>
}

async function loadUsers(term: string, pageSize: number, pageParam: string | undefined) {
  const where = term ? or(ilike(users.username, likePattern(term)), ilike(users.email, likePattern(term))) : undefined
  const [[{ c: totalUsers }], matchRows] = await Promise.all([
    db.select({ c: count() }).from(users),
    term ? db.select({ c: count() }).from(users).where(where) : Promise.resolve(null),
  ])
  const matched = matchRows ? matchRows[0].c : totalUsers
  const totalPages = Math.max(1, Math.ceil(matched / pageSize))
  const page = Math.min(Math.max(1, parseInt(pageParam ?? '1', 10) || 1), totalPages)

  const pagedUsers = await db.select({
    id: users.id,
    username: users.username,
    email: users.email,
    isActive: users.isActive,
    lastLoginAt: users.lastLoginAt,
    mustChangePassword: users.mustChangePassword,
    deletedAt: users.deletedAt,
  }).from(users).where(where).orderBy(desc(users.createdAt)).limit(pageSize).offset((page - 1) * pageSize)

  // Satu query untuk seluruh halaman (bukan satu per user): sebelumnya sampai 50 query paralel per render
  // menghabiskan koneksi pooler dan membuat respons RSC lambat/terputus saat navigasi client-side.
  const pageIds = pagedUsers.map(u => u.id)
  const [usageRows, lastActiveById] = await Promise.all([
    pageIds.length === 0
      ? Promise.resolve([] as { userId: string; cnt: number }[])
      : db.select({ userId: dailyUsage.userId, cnt: sql<number>`coalesce(sum(${dailyUsage.count}), 0)` })
          .from(dailyUsage)
          .where(and(inArray(dailyUsage.userId, pageIds), eq(dailyUsage.date, todayISO())))
          .groupBy(dailyUsage.userId),
    getLastActiveMap(pageIds, new Map(pagedUsers.map(u => [u.id, u.lastLoginAt]))),
  ])
  const usageByUser = new Map(usageRows.map(r => [r.userId, Number(r.cnt ?? 0)]))
  const rows = pagedUsers.map(u => ({ ...u, todayUsage: usageByUser.get(u.id) ?? 0, lastActive: lastActiveById.get(u.id) ?? null }))
  return { totalUsers, matched, totalPages, page, rows }
}

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; pageSize?: string; q?: string }>
}) {
  const { page: pageParam, pageSize: pageSizeParam, q } = await searchParams
  const pageSize = PAGE_SIZES.includes(Number(pageSizeParam)) ? Number(pageSizeParam) : DEFAULT_PAGE_SIZE
  const term = searchTerm(q)

  const globalLimit = await getGlobalLimit()
  // Daftar tanpa pencarian dibiarkan jatuh ke error.tsx; pencarian yang gagal cukup di kartunya saja.
  const data = await loadUsers(term, pageSize, pageParam).catch(e => {
    if (!term) throw e
    console.error('[admin/users] cari', e)
    return null
  })
  const { totalUsers, matched, totalPages, page, rows } = data ?? { totalUsers: 0, matched: 0, totalPages: 1, page: 1, rows: [] }

  const riwayatHref = (id: string) => `/admin/riwayat/${id}?from=list&fromPage=${page}&fromPageSize=${pageSize}`
  const pageLabel = `Hal. ${page} / ${totalPages} · ${fmtNum(matched)} user${term ? ' cocok' : ''}`
  const subtitle = !data ? 'Pencarian gagal' : term ? `${fmtNum(matched)} dari ${fmtNum(totalUsers)} user` : `${fmtNum(totalUsers)} user`
  const hrefPattern = `/admin/users?page=__PAGE__&pageSize=${pageSize}${term ? `&q=${encodeURIComponent(term)}` : ''}`
  const failed = <ErrorPanel title="Pencarian gagal" body="Periksa koneksi, lalu coba lagi." />
  const empty = term
    ? <EmptyState icon={Search} title={`Tidak ada user "${term}"`} description="Periksa ejaan username atau email-nya."
        action={<Button variant="outline" size="sm" href={`/admin/users?pageSize=${pageSize}`}>Hapus pencarian</Button>} />
    : <EmptyState icon={UserX} title="Belum ada user terdaftar" />

  const legend = (
    <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-secondary">
      <span className="inline-flex items-center gap-1.5"><Lock size={13} className="text-warning-text" aria-hidden />Wajib ganti password saat login berikutnya</span>
      <span>Email, login terakhir, platform, bahasa, dan perangkat ada di halaman Detail.</span>
    </p>
  )

  return (
    <AdminPage title="Manajemen User" breadcrumb={[{ label: 'Manajemen User' }]}>
      <Alert variant="info" title={`Limit global: ${globalLimit} foto/hari.`}>
        User tanpa limit khusus mengikuti nilai ini. Ubah di menu{' '}
        <TrackedLink href="/admin/config" className="text-link font-semibold underline hover:text-blue-700">Pengaturan</TrackedLink>.
      </Alert>

      <UserSearchProvider term={term} pageSize={pageSize}>
      {/* Desktop / tablet (md+) */}
      <Card
        outline="brand"
        icon={UsersIcon}
        title="Daftar User"
        subtitle={subtitle}
        tools={<><UserSearchInput className="w-64" /><PageSizeSelect value={pageSize} /></>}
        className="max-md:hidden"
        noPadding
        footer={matched > 0 ? <Pagination page={page} totalPages={totalPages} hrefPattern={hrefPattern} label={pageLabel} /> : undefined}
      >
        <UserSearchResults>
        {!data ? failed : <DataTable
          rows={rows}
          rowKey={u => u.id}
          striped
          emptyState={empty}
          minWidth={760}
          stickyLast
          columns={[
            { key: 'u', header: 'Username', render: u => (
              <div className="flex items-center gap-2.5">
                <Avatar name={u.username} size={30} />
                <span>
                  <TrackedLink href={`/admin/users/${u.id}`} className="font-semibold text-primary hover:text-link"><Mark text={u.username} term={term} /></TrackedLink>
                  <EmailMatch user={u} term={term} />
                </span>
                <StatusBadge active={u.isActive} deleted={!!u.deletedAt} />
                {u.mustChangePassword && <MustChangeLock />}
              </div>
            ) },
            { key: 'k', header: 'Aktif Terakhir', className: 'whitespace-nowrap', render: u => u.lastActive
              ? <span className="tabular-nums">{fmtDateTime(u.lastActive)}</span>
              : <span className="italic text-ink-600">—</span> },
            { key: 'm', header: 'Meal Hari Ini', align: 'center', className: 'tabular-nums', render: u => u.todayUsage },
            { key: 'a', header: 'Aksi', render: u => u.deletedAt ? null : <UserListActions user={u} riwayatHref={riwayatHref(u.id)} /> },
          ]}
        />}
        </UserSearchResults>
      </Card>

      {/* Mobile (<md): cards */}
      <div className="md:hidden flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-base text-secondary">{subtitle}</span>
          <PageSizeSelect value={pageSize} id="page-size-m" />
        </div>

        <UserSearchInput />

        <UserSearchResults>
        {rows.length === 0 && <div className="bg-surface rounded-md shadow-card">{data ? empty : failed}</div>}

        {rows.map(u => (
          <article key={u.id} className="bg-surface rounded-md shadow-card overflow-hidden">
            <div className="flex items-start gap-3 px-3.5 py-3">
              <Avatar name={u.username} size={38} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <TrackedLink href={`/admin/users/${u.id}`} className="font-semibold text-md text-primary truncate"><Mark text={u.username} term={term} /></TrackedLink>
                  {u.mustChangePassword && <MustChangeLock />}
                </div>
                <EmailMatch user={u} term={term} />
              </div>
              <StatusBadge active={u.isActive} deleted={!!u.deletedAt} />
            </div>
            <div className="grid grid-cols-2 divide-x divide-border border-t border-border">
              <div className="px-3.5 py-2.5">
                <p className="text-xs text-secondary">Aktif Terakhir</p>
                <p className="text-sm font-medium text-primary mt-0.5 tabular-nums">
                  {u.lastActive ? fmtDateTime(u.lastActive) : <span className="italic text-ink-600 font-normal">—</span>}
                </p>
              </div>
              <div className="px-3.5 py-2.5">
                <p className="text-xs text-secondary">Meal Hari Ini</p>
                <p className="text-lg font-bold tabular-nums text-primary">{u.todayUsage}</p>
              </div>
            </div>
            {u.deletedAt ? null : <UserListActions user={u} riwayatHref={riwayatHref(u.id)} mobileCard />}
          </article>
        ))}

        {matched > 0 && <Pagination page={page} totalPages={totalPages} hrefPattern={hrefPattern} label={pageLabel} />}
        </UserSearchResults>
      </div>
      </UserSearchProvider>

      {legend}
    </AdminPage>
  )
}
