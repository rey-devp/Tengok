import { describe, expect, test } from 'bun:test'
import { curateAudits, summarize } from './report-summary.js'

const lhr = {
  finalDisplayedUrl: 'https://example.com/',
  fetchTime: '2026-12-21T18:26:46Z',
  lighthouseVersion: '13.9.1',
  categories: {
    performance: {
      score: 0.99,
      auditRefs: [{ id: 'render-blocking-resources', group: 'insights', weight: 0 }],
    },
    accessibility: { score: 0.96, auditRefs: [{ id: 'color-contrast', weight: 0 }] },
    'best-practices': { score: 1 },
    seo: { score: 1 },
  },
  audits: {
    metrics: {
      details: {
        items: [
          {
            largestContentfulPaint: 596,
            totalBlockingTime: 42,
            cumulativeLayoutShift: 0.01,
            firstContentfulPaint: 437,
            speedIndex: 1230,
            observedFirstVisualChange: 438,
            observedLastVisualChange: 11770,
          },
        ],
      },
    },
    'server-response-time': { numericValue: 190 },
    'resource-summary': {
      details: {
        items: [
          { resourceType: 'total', transferSize: 1000 },
          { resourceType: 'script', transferSize: 600 },
          { resourceType: 'document', transferSize: 400 },
        ],
      },
    },
    'render-blocking-resources': {
      title: 'Render-blocking requests',
      description: 'Requests are blocking the page',
      score: 0,
      details: { overallSavingsMs: 100 },
    },
    'color-contrast': { title: 'Color contrast', description: 'Low contrast', score: 0 },
  },
}

describe('summarize', () => {
  test('converts scores to percentages', () => {
    const s = summarize(lhr)
    expect(s.scores).toEqual({
      performance: 99,
      accessibility: 96,
      bestPractices: 100,
      seo: 100,
    })
  })

  test('extracts metrics including TTFB from server-response-time', () => {
    const { metrics } = summarize(lhr)
    expect(metrics.lcp).toBe(596)
    expect(metrics.ttfb).toBe(190)
    expect(metrics.startRender).toBe(438)
    expect(metrics.visuallyComplete).toBe(11770)
  })

  test('builds page weight with total', () => {
    const { pageWeight } = summarize(lhr)
    expect(pageWeight.total).toBe(1000)
    expect(pageWeight.items).toEqual([
      { type: 'script', size: 600 },
      { type: 'document', size: 400 },
    ])
  })
})

describe('curateAudits', () => {
  test('keeps only known audits and attaches category/group', () => {
    const audits = curateAudits(lhr)
    expect(audits.map((a) => a.id)).toEqual(['render-blocking-resources', 'color-contrast'])
    expect(audits[0]).toMatchObject({
      category: 'performance',
      group: 'insights',
      savingsMs: 100,
    })
    expect(audits[1].category).toBe('accessibility')
  })

  test('returns empty array when nothing matches', () => {
    expect(curateAudits({ audits: {} })).toEqual([])
  })
})
