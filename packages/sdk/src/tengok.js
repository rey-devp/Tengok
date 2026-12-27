/**
 * Tengok tracker - lightweight behavior collector.
 *
 * Usage:
 *   <script async src="http://localhost:3001/tengok.js" data-key="tk_..."></script>
 *
 * Collects click / scroll / mousemove events, batches them and sends them
 * to the collector endpoint with navigator.sendBeacon.
 */
(function () {
  'use strict'

  if (window.__tengok) return
  window.__tengok = true

  var script = document.currentScript
  if (!script) return

  var apiKey = script.getAttribute('data-key')
  if (!apiKey) {
    console.warn('[tengok] missing data-key attribute')
    return
  }

  var endpoint =
    script.getAttribute('data-endpoint') ||
    new URL(script.src).origin + '/api/v1/collect'

  var BATCH_INTERVAL = 5000
  var MAX_BATCH = 200
  var MOVE_THROTTLE = 250
  var SCROLL_STEP = 4

  function createId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID()
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0
      var v = c === 'x' ? r : (r & 0x3) | 0x8
      return v.toString(16)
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
      /* storage unavailable (private mode, blocked cookies, ...) */
    }
  }

  var sessionId = storageGet(sessionStorage, 'tengok_sid')
  if (!sessionId) {
    sessionId = createId()
    storageSet(sessionStorage, 'tengok_sid', sessionId)
  }

  var visitorId = storageGet(localStorage, 'tengok_vid')
  if (!visitorId) {
    visitorId = createId()
    storageSet(localStorage, 'tengok_vid', visitorId)
  }

  var referrerHost = null
  try {
    if (document.referrer) referrerHost = new URL(document.referrer).hostname || null
  } catch {
    referrerHost = null
  }

  var utm = new URLSearchParams(location.search)
  var sessionMeta = {
    origin: location.origin,
    visitorId: visitorId,
    referrerHost: referrerHost,
    utmSource: utm.get('utm_source'),
    utmMedium: utm.get('utm_medium'),
    utmCampaign: utm.get('utm_campaign'),
  }

  var queue = []

  function device() {
    if (innerWidth < 640) return 'mobile'
    if (innerWidth < 1024) return 'tablet'
    return 'desktop'
  }

  function selectorFor(el) {
    if (!el || el.nodeType !== 1) return null
    if (el.id) return '#' + el.id
    var parts = []
    var node = el
    for (var depth = 0; node && node.nodeType === 1 && depth < 4; depth++) {
      var part = node.tagName.toLowerCase()
      if (node.classList && node.classList.length) {
        part += '.' + Array.prototype.slice.call(node.classList, 0, 2).join('.')
      }
      parts.unshift(part)
      node = node.parentElement
    }
    return parts.join(' > ')
  }

  function push(type, data) {
    var doc = document.documentElement
    var evt = {
      type: type,
      path: location.pathname,
      sessionId: sessionId,
      device: device(),
      viewportW: innerWidth,
      viewportH: innerHeight,
      documentW: Math.max(doc.scrollWidth, innerWidth),
      documentH: Math.max(doc.scrollHeight, innerHeight),
      ts: Date.now(),
    }
    for (var k in sessionMeta) {
      if (sessionMeta[k] != null) evt[k] = sessionMeta[k]
    }
    for (var k in data) evt[k] = data[k]
    queue.push(evt)
    if (queue.length >= MAX_BATCH) flush()
  }

  function flush() {
    if (!queue.length) return
    var batch = queue
    queue = []
    var body = JSON.stringify({ events: batch })
    if (navigator.sendBeacon) {
      // text/plain keeps the beacon a "simple request" (no CORS preflight).
      navigator.sendBeacon(
        endpoint + '?key=' + encodeURIComponent(apiKey),
        new Blob([body], { type: 'text/plain' }),
      )
    } else {
      fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tengok-Key': apiKey },
        body: body,
        keepalive: true,
      }).catch(function () {})
    }
  }

  addEventListener(
    'click',
    function (e) {
      push('click', {
        x: Math.round(e.clientX),
        y: Math.round(e.clientY),
        pageX: Math.round(scrollX + e.clientX),
        pageY: Math.round(scrollY + e.clientY),
        selector: selectorFor(e.target),
      })
    },
    { capture: true, passive: true },
  )

  var maxScroll = 0
  addEventListener(
    'scroll',
    function () {
      var doc = document.documentElement
      var height = Math.max(doc.scrollHeight, 1)
      var depth = Math.min(100, Math.round(((scrollY + innerHeight) / height) * 100))
      if (depth >= maxScroll + SCROLL_STEP) {
        maxScroll = depth
        push('scroll', {
          scrollDepth: depth,
          y: Math.round(scrollY),
          pageX: Math.round(scrollX),
          pageY: Math.round(scrollY),
        })
      }
    },
    { passive: true },
  )

  var lastMove = 0
  addEventListener(
    'mousemove',
    function (e) {
      var now = Date.now()
      if (now - lastMove < MOVE_THROTTLE) return
      lastMove = now
      push('mousemove', {
        x: Math.round(e.clientX),
        y: Math.round(e.clientY),
        pageX: Math.round(scrollX + e.clientX),
        pageY: Math.round(scrollY + e.clientY),
      })
    },
    { passive: true },
  )

  addEventListener('pagehide', flush)
  addEventListener('beforeunload', flush)
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flush()
  })
  setInterval(flush, BATCH_INTERVAL)
})()
