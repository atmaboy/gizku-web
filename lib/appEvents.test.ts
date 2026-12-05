import { describe, expect, it } from 'vitest'
import { parseReviewPromptEvent } from './appEvents'

describe('parseReviewPromptEvent', () => {
  it('accepts a completed event with duration and likelyShown', () => {
    expect(parseReviewPromptEvent({ type: 'review_prompt', event: 'completed', attempt: 1, durationMs: 4200, likelyShown: true }))
      .toEqual({ event: 'completed', attempt: 1, durationMs: 4200, likelyShown: true, skipReason: null })
  })
  it('keeps skipReason only for skipped events and only for known reasons', () => {
    expect(parseReviewPromptEvent({ type: 'review_prompt', event: 'skipped', skipReason: 'cooldown' })?.skipReason).toBe('cooldown')
    expect(parseReviewPromptEvent({ type: 'review_prompt', event: 'skipped', skipReason: "x'; drop table" })?.skipReason).toBeNull()
    expect(parseReviewPromptEvent({ type: 'review_prompt', event: 'requested', skipReason: 'cooldown' })?.skipReason).toBeNull()
  })
  it('drops out-of-range or non-integer numbers instead of rejecting the event', () => {
    const e = parseReviewPromptEvent({ type: 'review_prompt', event: 'error', attempt: -1, durationMs: 1.5, likelyShown: 'yes' })
    expect(e).toEqual({ event: 'error', attempt: null, durationMs: null, likelyShown: null, skipReason: null })
    expect(parseReviewPromptEvent({ type: 'review_prompt', event: 'error', durationMs: 99_999_999_999 })?.durationMs).toBeNull()
  })
  it('rejects unknown types, unknown events and non-objects', () => {
    expect(parseReviewPromptEvent(null)).toBeNull()
    expect(parseReviewPromptEvent('requested')).toBeNull()
    expect(parseReviewPromptEvent({ event: 'requested' })).toBeNull()
    expect(parseReviewPromptEvent({ type: 'other', event: 'requested' })).toBeNull()
    expect(parseReviewPromptEvent({ type: 'review_prompt', event: 'shown' })).toBeNull()
  })
})
