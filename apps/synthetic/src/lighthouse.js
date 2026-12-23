/**
 * Lighthouse engine for the synthetic worker (S1).
 *
 * Launches the Chromium that Playwright installed, runs Lighthouse against a
 * URL, stores the raw JSON report on disk and returns a curated summary.
 *
 * CLI (for testing):
 *   node src/lighthouse.js <url> [desktop|mobile]
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'
import { launch } from 'chrome-launcher'
import lighthouse from 'lighthouse'
import { chromium } from 'playwright'
import { summarize } from './report-summary.js'

const REPORTS_DIR = path.join(import.meta.dirname, '../../../data/reports')

const CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo']

export async function runLighthouse(url, { device = 'desktop' } = {}) {
  mkdirSync(REPORTS_DIR, { recursive: true })

  const chromePath = chromium.executablePath()
  const chrome = await launch({
    chromePath,
    chromeFlags: ['--headless=new', '--no-first-run', '--disable-gpu'],
  })

  try {
    const mobile = device === 'mobile'
    const result = await lighthouse(url, {
      port: chrome.port,
      output: 'json',
      logLevel: 'error',
      onlyCategories: CATEGORIES,
      formFactor: mobile ? 'mobile' : 'desktop',
      screenEmulation: mobile
        ? { mobile: true, width: 412, height: 823, deviceScaleFactor: 1.75, disabled: false }
        : { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false },
      throttlingMethod: 'simulate',
    })

    if (!result?.lhr) throw new Error('Lighthouse returned no result')

    const file = path.join(REPORTS_DIR, `${randomUUID()}.json`)
    writeFileSync(file, JSON.stringify(result.lhr))
    return { file, summary: summarize(result.lhr) }
  } finally {
    await chrome.kill()
  }
}

// CLI entry point
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.argv[2]
  if (!url) {
    console.error('usage: node src/lighthouse.js <url> [desktop|mobile]')
    process.exit(1)
  }
  const { file, summary } = await runLighthouse(url, { device: process.argv[3] ?? 'desktop' })
  console.log(JSON.stringify(summary, null, 2))
  console.log('raw report:', file)
  process.exit(0)
}
