import { describe, expect, test } from 'bun:test'
import { rangeFrom, timeAgo } from './format.js'

describe('timeAgo', () => {
  test('formats minutes', () => {
    const tenMinAgo = new Date(Date.now() - 10 * 60_000).toISOString()
    expect(timeAgo(tenMinAgo)).toBe('10m ago')
  })

  test('formats hours', () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 3600_000).toISOString()
    expect(timeAgo(twoHoursAgo)).toBe('2h ago')
  })

  test('handles invalid input', () => {
    expect(timeAgo('not-a-date')).toBe('—')
  })
})

describe('rangeFrom', () => {
  test('24h is roughly one day back', () => {
    const diff = Date.now() - new Date(rangeFrom('24h')).getTime()
    expect(Math.abs(diff - 86_400_000)).toBeLessThan(5000)
  })

  test('7d is roughly a week back', () => {
    const diff = Date.now() - new Date(rangeFrom('7d')).getTime()
    expect(Math.abs(diff - 7 * 86_400_000)).toBeLessThan(5000)
  })
})
