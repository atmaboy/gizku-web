import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { FEATURES, RELEASES, UPDATE_MIN_VERSION, latestRelease, storeVersions, type Platform, type Release } from './releaseNotes'

const SEMVER = /^\d+\.\d+\.\d+$/

function cmp(a: string, b: string) {
  const [pa, pb] = [a, b].map(v => v.split('.').map(Number))
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i]
  return 0
}

const platforms: Platform[] = ['web', 'mobile']

describe.each(platforms)('release notes (%s)', platform => {
  const releases = RELEASES[platform]

  it('has releases, each with a semver version, ISO date, and at least one change', () => {
    expect(releases.length).toBeGreaterThan(0)
    for (const r of releases) {
      expect(r.version).toMatch(SEMVER)
      expect(r.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(r.changes.length).toBeGreaterThan(0)
    }
  })

  it('is ordered newest first with strictly decreasing versions and non-increasing dates', () => {
    for (let i = 1; i < releases.length; i++) {
      expect(cmp(releases[i - 1].version, releases[i].version)).toBeGreaterThan(0)
      expect(releases[i - 1].date >= releases[i].date).toBe(true)
    }
  })

  it('has a feature list', () => {
    expect(FEATURES[platform].length).toBeGreaterThan(0)
  })

  it("only marks a feature unreleasedIn a version that is still 'unreleased' (drop the mark once released)", () => {
    for (const g of FEATURES[platform]) {
      for (const it of g.items) {
        if (!it.unreleasedIn) continue
        const r = releases.find(x => x.version === it.unreleasedIn)
        expect(r, `${it.name}: no release ${it.unreleasedIn}`).toBeDefined()
        // Fitur khusus satu store tetap 'belum rilis' sampai versinya tayang di store itu.
        if (it.onlyOn && !r?.stores?.[it.onlyOn]) continue
        expect(r?.status, `${it.name}: release ${it.unreleasedIn} is no longer unreleased`).toBe('unreleased')
      }
    }
  })
})

describe('web version', () => {
  it('matches package.json — bump both together on every release (see CLAUDE.md)', () => {
    const pkg = JSON.parse(readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')) as { version: string }
    expect(pkg.version).toBe(latestRelease('web').version)
  })
})

describe('store status per platform (mobile)', () => {
  const tracked = RELEASES.mobile.filter(r => cmp(r.version, UPDATE_MIN_VERSION) >= 0)

  it("requires at least one store date once a tracked version is 'released', and none while 'unreleased'", () => {
    for (const r of tracked) {
      const dates = Object.values(r.stores ?? {})
      if (r.status === 'unreleased') expect(dates, r.version).toEqual([])
      else expect(dates.length, r.version).toBeGreaterThan(0)
    }
  })

  it('uses ISO dates', () => {
    for (const r of RELEASES.mobile) {
      for (const d of Object.values(r.stores ?? {})) expect(d, r.version).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
  })

  it('lists store versions per platform, oldest first, from the minimum version up', () => {
    const rel = (version: string, stores?: Release['stores']): Release => ({ version, date: '2027-01-01', stores, changes: [] })
    const list = [rel('1.10.0', { android: '2027-03-01' }), rel('1.9.0', { android: '2027-02-01', ios: '2027-02-02' }), rel('1.6.0'), rel('1.5.0', { ios: '2027-01-01' }), rel('1.4.0', { android: '2026-12-17' })]
    expect(storeVersions('android', list)).toEqual(['1.9.0', '1.10.0'])
    expect(storeVersions('ios', list)).toEqual(['1.5.0', '1.9.0'])
  })
})

