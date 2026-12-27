/**
 * Tengok feedback widget - optional companion to the analytics tracker.
 *
 * Usage:
 *   <script async src="https://api.example.com/tengok-feedback.js"
 *           data-key="tk_..." data-survey-id="..."></script>
 *
 * Shows a small Feedback button; submitting stores answers against the
 * current session/visitor when the analytics SDK has already run.
 */
(function () {
  'use strict'

  if (window.__tengokFeedback) return
  window.__tengokFeedback = true

  var script = document.currentScript
  if (!script) return

  var apiKey = script.getAttribute('data-key')
  if (!apiKey) {
    console.warn('[tengok-feedback] missing data-key attribute')
    return
  }

  var surveyId = script.getAttribute('data-survey-id')
  var origin = new URL(script.src).origin
  var configUrl =
    origin +
    '/api/v1/feedback/config?key=' +
    encodeURIComponent(apiKey) +
    (surveyId ? '&survey=' + encodeURIComponent(surveyId) : '')
  var submitUrl = origin + '/api/v1/feedback/responses?key=' + encodeURIComponent(apiKey)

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

  var sentKey = 'tengok_fb_sent'
  if (storageGet(sessionStorage, sentKey)) return

  function el(tag, css, text) {
    var node = document.createElement(tag)
    if (css) node.style.cssText = css
    if (text != null) node.textContent = text
    return node
  }

  var root = el(
    'div',
    'position:fixed;right:16px;bottom:16px;z-index:2147483000;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;',
  )
  var button = el(
    'button',
    'background:#7553ff;color:#fff;border:0;border-radius:999px;padding:10px 16px;font-size:13px;font-weight:600;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.35);',
    'Feedback',
  )
  button.type = 'button'
  root.appendChild(button)
  document.addEventListener('DOMContentLoaded', function () {
    document.body.appendChild(root)
  })
  if (document.body) document.body.appendChild(root)

  var panel = null
  var answers = {}

  function closePanel() {
    if (panel) panel.remove()
    panel = null
  }

  function isValid() {
    return Object.keys(answers).length > 0
  }

  function renderPanel(survey) {
    closePanel()
    panel = el(
      'div',
      'position:fixed;right:16px;bottom:72px;width:320px;max-width:calc(100vw - 32px);background:#241c33;color:#f6f3ee;border:1px solid #3a3050;border-radius:12px;padding:18px;box-shadow:0 20px 50px rgba(0,0,0,.5);z-index:2147483000;',
    )
    panel.appendChild(
      el('div', 'font-size:15px;font-weight:700;margin-bottom:4px;', survey.title),
    )
    panel.appendChild(
      el('div', 'font-size:12px;color:#b3a8c4;margin-bottom:12px;', 'Jawabanmu membantu kami meningkatkan halaman ini.'),
    )

    var questions = survey.questions || []
    questions.forEach(function (q) {
      var wrap = el('div', 'margin-bottom:14px;')
      wrap.appendChild(el('label', 'display:block;font-size:12px;font-weight:600;margin-bottom:6px;', q.label))
      if (q.type === 'rating') {
        var row = el('div', 'display:flex;gap:6px;')
        for (var n = 1; n <= 5; n++) {
          ;(function (value) {
            var b = el(
              'button',
              'flex:1;padding:7px 0;border-radius:8px;border:1px solid #3a3050;background:#181225;color:#f6f3ee;cursor:pointer;font-size:13px;',
              String(value),
            )
            b.type = 'button'
            b.onclick = function () {
              answers[q.id] = value
              Array.prototype.forEach.call(row.children, function (child) {
                child.style.background = '#181225'
                child.style.borderColor = '#3a3050'
              })
              b.style.background = '#7553ff'
              b.style.borderColor = '#7553ff'
            }
            row.appendChild(b)
          })(n)
        }
        wrap.appendChild(row)
      } else if (q.type === 'choice') {
        ;(q.options || []).forEach(function (option) {
          var label = el('label', 'display:flex;gap:8px;align-items:center;font-size:13px;padding:4px 0;cursor:pointer;')
          var input = document.createElement('input')
          input.type = 'radio'
          input.name = 'tengok-' + q.id
          input.value = option
          input.addEventListener('change', function () {
            if (input.checked) answers[q.id] = option
          })
          label.appendChild(input)
          label.appendChild(document.createTextNode(option))
          wrap.appendChild(label)
        })
      } else {
        var area = document.createElement('textarea')
        area.maxLength = 500
        area.rows = 3
        area.placeholder = 'Tulis jawaban (opsional)'
        area.style.cssText =
          'width:100%;box-sizing:border-box;background:#181225;color:#f6f3ee;border:1px solid #3a3050;border-radius:8px;padding:8px;font-size:13px;resize:vertical;'
        area.addEventListener('input', function () {
          answers[q.id] = area.value
        })
        wrap.appendChild(area)
      }
      panel.appendChild(wrap)
    })

    var errorBox = el('div', 'display:none;color:#ff8f9e;font-size:12px;margin-bottom:8px;')
    panel.appendChild(errorBox)

    var actions = el('div', 'display:flex;gap:8px;justify-content:flex-end;margin-top:4px;')
    var cancel = el(
      'button',
      'background:transparent;color:#b3a8c4;border:1px solid #3a3050;border-radius:8px;padding:8px 12px;font-size:13px;cursor:pointer;',
      'Batal',
    )
    cancel.type = 'button'
    cancel.onclick = closePanel
    var submit = el(
      'button',
      'background:#7553ff;color:#fff;border:0;border-radius:8px;padding:8px 14px;font-size:13px;font-weight:600;cursor:pointer;',
      'Kirim',
    )
    submit.type = 'button'
    submit.onclick = function () {
      var required = questions.filter(function (q) {
        return q.type !== 'text'
      })
      var missing = required.some(function (q) {
        return answers[q.id] == null || answers[q.id] === ''
      })
      if (missing) {
        errorBox.textContent = 'Lengkapi pertanyaan wajib terlebih dahulu.'
        errorBox.style.display = 'block'
        return
      }
      if (!isValid()) return
      submit.disabled = true
      submit.textContent = 'Mengirim…'
      var payload = {
        surveyId: survey.id,
        sessionId: storageGet(sessionStorage, 'tengok_sid'),
        visitorId: storageGet(localStorage, 'tengok_vid'),
        path: location.pathname,
        answers: answers,
      }
      fetch(submitUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify(payload),
        keepalive: true,
      })
        .then(function (res) {
          if (!res.ok) throw new Error('submit failed')
          storageSet(sessionStorage, sentKey, '1')
          closePanel()
          root.remove()
          window.__tengokFeedback = true
        })
        .catch(function () {
          submit.disabled = false
          submit.textContent = 'Kirim'
          errorBox.textContent = 'Gagal mengirim. Coba lagi.'
          errorBox.style.display = 'block'
        })
    }
    actions.appendChild(cancel)
    actions.appendChild(submit)
    panel.appendChild(actions)
    document.body.appendChild(panel)
  }

  button.addEventListener('click', function () {
    if (panel) {
      closePanel()
      return
    }
    button.textContent = 'Memuat…'
    fetch(configUrl, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('config failed')
        return res.json()
      })
      .then(function (data) {
        button.textContent = 'Feedback'
        if (data && data.survey) renderPanel(data.survey)
      })
      .catch(function () {
        button.textContent = 'Feedback'
        console.warn('[tengok-feedback] could not load survey config')
      })
  })
})()
