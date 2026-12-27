import { record } from 'rrweb'

/**
 * Tengok session replay recorder (optional companion snippet).
 *
 *   <script async src="https://api.example.com/tengok-replay.js"
 *           data-key="tk_..." data-sample-rate="1.0"></script>
 *
 * Records rrweb events in chunks and beacons them to the collector.
 * Inputs are masked by rrweb; elements marked [data-tengok-block] are
 * not recorded. Bundled into tengok-replay.js by scripts/build-replay.mjs.
 */
if (!window.__tengokReplay) {
  window.__tengokReplay = true

  const script = document.currentScript
  const apiKey = script?.getAttribute('data-key')
  if (apiKey && navigator.doNotTrack !== '1') {
    const endpoint = `${new URL(script.src).origin}/api/v1/replay/chunks?key=${encodeURIComponent(apiKey)}`
    const sampleRate = Math.min(1, Math.max(0, Number(script.getAttribute('data-sample-rate') ?? 1) || 0))

    function createId() {
      if (window.crypto?.randomUUID) return crypto.randomUUID()
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
      })
    }
    function storageGet(storage, key) {
      try {
        return storage.getItem(key)
      } catch {
        return null
      }
    }
    function storageSet(storage, key, value) {
      try {
        storage.setItem(key, value)
      } catch {
        /* ignore */
      }
    }

    let sessionId = storageGet(sessionStorage, 'tengok_sid')
    if (!sessionId) {
      sessionId = createId()
      storageSet(sessionStorage, 'tengok_sid', sessionId)
    }
    const visitorId = storageGet(localStorage, 'tengok_vid')

    const hash = [...sessionId].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 0)
    const sampledIn = sampleRate >= 1 || hash % 1000 < sampleRate * 1000

    if (sampledIn) {
      const MAX_EVENTS = 100_000
      const MAX_DURATION_MS = 10 * 60_000
      const startedAt = Date.now()
      let buffer = []
      let seq = 0
      let totalEvents = 0
      let stopped = false

      function sendChunk(events, final) {
        const payload = {
          sessionId,
          visitorId,
          path: location.pathname,
          seq,
          recordedAt: Date.now(),
          viewportW: innerWidth,
          viewportH: innerHeight,
          events,
        }
        const body = JSON.stringify(payload)
        // The initial full snapshot routinely exceeds the sendBeacon size
        // limit (~64KB), so periodic flushes use fetch; only the final
        // pagehide flush tries the beacon first, then falls back to fetch.
        if (final && navigator.sendBeacon) {
          const ok = navigator.sendBeacon(endpoint, new Blob([body], { type: 'text/plain' }))
          if (ok) {
            seq += 1
            return Promise.resolve(true)
          }
        }
        return fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain' },
          body,
          // Keepalive requests are quota-limited (~64KB) in browsers and
          // stall with large snapshots; only the final flush needs it.
          keepalive: final,
        })
          .then((res) => {
            if (res.ok) seq += 1
            return res.ok
          })
          .catch(() => false)
      }

      function flush(final = false) {
        if (!buffer.length || flush.inFlight) return !buffer.length
        const events = buffer
        buffer = []
        flush.inFlight = true
        sendChunk(events, final)
          .then((ok) => {
            if (!ok) buffer = events.concat(buffer)
          })
          .finally(() => {
            flush.inFlight = false
          })
        return true
      }

      const stopRecording = record({
        emit(event) {
          if (stopped) return
          buffer.push(event)
          totalEvents += 1
          if (buffer.length >= 200) flush()
          if (totalEvents >= MAX_EVENTS || Date.now() - startedAt >= MAX_DURATION_MS) {
            stopped = true
            flush(true)
            stopRecording?.()
          }
        },
        maskAllInputs: true,
        maskTextSelectors: ['[data-tengok-mask]', 'input', 'textarea', 'select'],
        blockSelector: '[data-tengok-block], script, style, iframe, object, embed',
        ignoreClass: 'tengok-ignore',
        recordCanvas: false,
        collectFonts: false,
      })

      setInterval(() => flush(), 5000)
      addEventListener('pagehide', () => {
        flush(true)
        stopRecording?.()
      })
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flush(true)
      })
    }
  }
}
