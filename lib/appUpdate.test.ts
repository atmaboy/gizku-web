import { describe, expect, it } from 'vitest'
import {
  decideUpdate, defaultAppUpdateConfig, describeChanges, parseAppUpdateConfig, validateAppUpdate,
  type AppUpdateConfig, type PlatformUpdate,
} from './appUpdate'
import { compareSemver } from './version'

const VERSIONS = ['1.5.0', '1.5.1', '1.9.0', '1.10.0']

function platform(patch: Partial<PlatformUpdate> = {}): PlatformUpdate {
  return { ...defaultAppUpdateConfig().android, latest: '1.10.0', rollout: true, mode: 'force', upTo: '1.9.0', ...patch }
}
const config = (patch: Partial<PlatformUpdate> = {}): AppUpdateConfig => ({ ...defaultAppUpdateConfig(), android: platform(patch) })
const android = (version: string) => ({ platform: 'android' as const, version })

describe('compareSemver', () => {
  it('compares each part as a number and ignores suffixes', () => {
    expect(compareSemver('1.10.0', '1.9.0')).toBeGreaterThan(0)
    expect(compareSemver('1.5.0-beta', '1.5.0')).toBe(0)
    expect(compareSemver('1.5.0+42', '1.5.1')).toBeLessThan(0)
  })
})

describe('decideUpdate', () => {
  it('returns force with filled copy and no repeatDays', () => {
    const d = decideUpdate(config(), android('1.9.0'), null)
    expect(d).toMatchObject({ kind: 'force', latest: '1.10.0', storeUrl: expect.stringContaining('play.google.com') })
    expect(d).not.toHaveProperty('repeatDays')
    expect(d).not.toHaveProperty('userIds')
  })

  it('returns soft with repeatDays and {versi} replaced', () => {
    const d = decideUpdate(config({ mode: 'soft', repeatDays: 7 }), android('1.5.0'), null)
    expect(d).toMatchObject({ kind: 'soft', repeatDays: 7 })
    expect(d?.copy.id.title).toBe('Gizku 1.10.0 sudah ada')
    expect(d?.copy.en.title).toBe('Gizku 1.10.0 is here')
  })

  it('returns nothing when off, up to date, newer, above upTo, or without client', () => {
    expect(decideUpdate(config({ mode: 'off' }), android('1.5.0'), null)).toBeNull()
    expect(decideUpdate(config({ upTo: '1.10.0' }), android('1.10.0'), null)).toBeNull()
    expect(decideUpdate(config(), android('2.0.0'), null)).toBeNull()
    expect(decideUpdate(config({ upTo: '1.5.1' }), android('1.9.0'), null)).toBeNull()
    expect(decideUpdate(config({ latest: null }), android('1.5.0'), null)).toBeNull()
    expect(decideUpdate(config(), null, null)).toBeNull()
  })

  it('keeps platforms separate', () => {
    expect(decideUpdate(config(), { platform: 'ios', version: '1.5.0' }, null)).toBeNull()
  })

  it('limits selected-user updates to logged-in users on the list', () => {
    const c = config({ audience: 'some', userIds: ['u1'] })
    expect(decideUpdate(c, android('1.5.0'), 'u1')?.kind).toBe('force')
    expect(decideUpdate(c, android('1.5.0'), 'u2')).toBeNull()
    expect(decideUpdate(c, android('1.5.0'), null)).toBeNull()
  })
})

describe('parseAppUpdateConfig', () => {
  it('falls back to off when empty or broken', () => {
    for (const raw of [null, '', '{', '[]', '{"android":5}']) {
      expect(parseAppUpdateConfig(raw).android.mode).toBe('off')
    }
  })

  it('round-trips a saved config', () => {
    const c = config({ audience: 'some', userIds: ['a', 'b'] })
    expect(parseAppUpdateConfig(JSON.stringify(c))).toEqual(c)
  })
})

describe('validateAppUpdate', () => {
  const check = (patch: Partial<PlatformUpdate> = {}, versions = VERSIONS) => validateAppUpdate('android', platform(patch), versions)

  it('accepts a complete config', () => {
    expect(check()).toBeNull()
    expect(check({ mode: 'off', upTo: null })).toBeNull()
  })

  it('requires a released latest version and rollout', () => {
    expect(check({ latest: '2.0.0' })).toMatch(/Terbaru/)
    expect(check({ rollout: false })).toBe('Rollout belum 100%')
    expect(check({ mode: 'off', rollout: false })).toBe('Rollout belum 100%')
  })

  it('requires upTo to be a known version older than latest', () => {
    expect(check({ upTo: '1.10.0' })).toMatch(/lebih lama/)
    expect(check({ upTo: '1.6.0' })).toMatch(/lebih lama/)
    expect(check({ upTo: null })).toMatch(/lebih lama/)
  })

  it('accepts 1–200 selected users and rejects the 201st', () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `u${i}`)
    expect(check({ audience: 'some', userIds: [] })).toBe('Daftar user kosong')
    expect(check({ audience: 'some', userIds: ids(200) })).toBeNull()
    expect(check({ audience: 'some', userIds: ids(201) })).toBe('Maksimal 200 user')
  })

  it('checks text only for the chosen kind', () => {
    const base = defaultAppUpdateConfig().android.copy
    const copy = { force: base.force, soft: { id: { title: '', body: '' }, en: base.soft.en } }
    expect(check({ copy })).toBeNull()
    expect(check({ mode: 'soft', copy })).toBe('Teks ID / EN kosong')
    const long = { ...base, force: { ...base.force, en: { title: 'x'.repeat(41), body: 'ok' } } }
    expect(check({ copy: long })).toMatch(/Judul maksimal/)
  })

  it('requires an https store link on the matching host', () => {
    for (const storeUrl of ['', 'http://play.google.com/x', 'https://apps.apple.com/app/id1', 'https://play.google.com.evil.com/x']) {
      expect(check({ storeUrl }), storeUrl).toMatch(/Tautan/)
    }
  })

  it('lets an unreleased platform store only its link', () => {
    const ios = { ...defaultAppUpdateConfig().ios, storeUrl: 'https://apps.apple.com/app/id123456' }
    expect(validateAppUpdate('ios', ios, [])).toBeNull()
    expect(validateAppUpdate('ios', { ...ios, mode: 'force' }, [])).toMatch(/Belum ada versi/)
  })
})

describe('describeChanges', () => {
  it('logs counts, never user ids', () => {
    const before = platform({ mode: 'soft', audience: 'some', userIds: ['secret-1'] })
    const after = platform({ mode: 'force', audience: 'some', userIds: ['secret-1', 'secret-2'] })
    const changes = describeChanges(before, after)
    expect(changes).toEqual([{ field: 'update', from: 'Soft ≤1.9.0, 1 user', to: 'Force ≤1.9.0, 2 user' }])
    expect(JSON.stringify(changes)).not.toContain('secret')
  })

  it('notices a swapped list of the same size', () => {
    const changes = describeChanges(
      platform({ audience: 'some', userIds: ['a'] }),
      platform({ audience: 'some', userIds: ['b'] }),
    )
    expect(changes).toEqual([{ field: 'users', from: '1 user', to: '1 user' }])
  })

  it('is empty when nothing changed', () => {
    expect(describeChanges(platform(), platform())).toEqual([])
  })
})
