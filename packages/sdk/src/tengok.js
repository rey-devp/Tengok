/**
 * Tengok tracker - lightweight behavior collector.
 *
 * Usage (script tag):
 *   <script async src="http://localhost:3001/tengok.js" data-key="tk_..."></script>
 *
 * Usage (programmatic / @tengok/sdk):
 *   window.TengokInit({ key: 'tk_...', endpoint: 'http://localhost:3001/api/v1/collect' })
 *
 * Collects click / scroll / mousemove events (plus optional data-tengok-menu tags),
 * batches them and sends them to the collector endpoint with navigator.sendBeacon.
 */
(function () {
  'use strict'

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

  function menuKeyFor(el) {
    if (!el || typeof el.closest !== 'function') return null
    var target = el.closest('[data-tengok-menu]')
    if (!target) return null
    var raw = target.getAttribute('data-tengok-menu')
    if (typeof raw !== 'string') return null
    var cleaned = raw.trim().slice(0, 80)
    return cleaned || null
  }

  function initTengok(options) {
    if (window.__tengok) return
    var opts = options || {}
    var apiKey = opts.key
    if (!apiKey) {
      console.warn('[tengok] missing key')
      return
    }
    var endpoint = opts.endpoint
    if (!endpoint) {
      console.warn('[tengok] missing endpoint')
      return
    }

    window.__tengok = true

    var BATCH_INTERVAL = opts.batchInterval || 5000
    var MAX_BATCH = opts.maxBatch || 200
    var MOVE_THROTTLE = opts.moveThrottle || 250
    var SCROLL_STEP = opts.scrollStep || 4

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
    var currentPath = location.pathname
    var maxScroll = 0

    function syncPath() {
      if (location.pathname !== currentPath) {
        currentPath = location.pathname
        maxScroll = 0
      }
    }

    function push(type, data) {
      syncPath()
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
      for (var d in data) {
        if (data[d] != null) evt[d] = data[d]
      }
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

    // Track SPA route changes so scrollDepth resets on each page.
    ['pushState', 'replaceState'].forEach(function (method) {
      var original = history[method]
      if (typeof original !== 'function') return
      history[method] = function () {
        var result = original.apply(this, arguments)
        syncPath()
        return result
      }
    })
    addEventListener('popstate', syncPath)

    addEventListener(
      'click',
      function (e) {
        push('click', {
          x: Math.round(e.clientX),
          y: Math.round(e.clientY),
          pageX: Math.round(scrollX + e.clientX),
          pageY: Math.round(scrollY + e.clientY),
          selector: selectorFor(e.target),
          menuKey: menuKeyFor(e.target),
        })
      },
      { capture: true, passive: true },
    )

    addEventListener(
      'scroll',
      function () {
        syncPath()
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
  }

  window.TengokInit = initTengok

  // Auto-init when loaded via <script src=".../tengok.js" data-key="...">
  var script = document.currentScript
  if (script) {
    var apiKey = script.getAttribute('data-key')
    if (apiKey) {
      var endpoint =
        script.getAttribute('data-endpoint') ||
        new URL(script.src).origin + '/api/v1/collect'
      initTengok({ key: apiKey, endpoint: endpoint })
    }
  }
})()
