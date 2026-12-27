import './tengok.js'

/**
 * Initialize the Tengok behavior tracker in SPA / bundled apps.
 *
 * @param {object} options
 * @param {string} options.key Project API key (e.g. "tk_...")
 * @param {string} options.endpoint Collector endpoint (e.g. "http://localhost:3001/api/v1/collect")
 * @param {number} [options.batchInterval] Flush interval in ms (default: 5000)
 * @param {number} [options.maxBatch] Max events per batch (default: 200)
 * @param {number} [options.moveThrottle] Mousemove throttle in ms (default: 250)
 * @param {number} [options.scrollStep] Scroll depth step in % (default: 4)
 */
export function initTengok(options) {
  if (typeof window === 'undefined' || typeof window.TengokInit !== 'function') return
  window.TengokInit(options)
}
