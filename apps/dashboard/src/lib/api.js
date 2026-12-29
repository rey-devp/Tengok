const BASE = import.meta.env.VITE_API_URL ?? '/api'

async function request(path, { method = 'GET', body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) {
    const payload = await res.json().catch(() => ({}))
    throw new Error(payload.error ?? `HTTP ${res.status}`)
  }
  return res.json()
}

function buildHeatmapParams({
  selector,
  type,
  device,
  from,
  to,
  limit,
  visitorType,
  referrerHost,
  utmSource,
  utmCampaign,
  browser,
  platform,
} = {}) {
  const params = new URLSearchParams()
  if (selector) params.set('selector', selector)
  if (type) params.set('type', type)
  if (device && device !== 'all') params.set('device', device)
  if (platform && platform !== 'all') params.set('platform', platform)
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  if (limit) params.set('limit', limit)
  if (visitorType && visitorType !== 'all') params.set('visitorType', visitorType)
  if (referrerHost) params.set('referrerHost', referrerHost)
  if (utmSource) params.set('utmSource', utmSource)
  if (utmCampaign) params.set('utmCampaign', utmCampaign)
  if (browser && browser !== 'all') params.set('browser', browser)
  return params
}

export const api = {
  me: () => fetch(BASE + '/auth/me').then((r) => r.json()),
  register: ({ name, email, password }) =>
    request('/auth/register', { method: 'POST', body: { name, email, password } }),
  login: ({ email, password }) =>
    request('/auth/login', { method: 'POST', body: { email, password } }),
  logout: () => request('/auth/logout', { method: 'POST' }),

  overview: () => request('/v1/overview'),
  pages: () => request('/v1/pages'),
  pageEvents: (id, filters) => request(`/v1/pages/${id}/events?${buildHeatmapParams(filters)}`),
  pageSessions: (id, filters) =>
    request(`/v1/pages/${id}/sessions?${buildHeatmapParams(filters)}`),
  menuUsage: ({ from, to, device } = {}) => {
    const params = new URLSearchParams()
    if (from) params.set('from', from)
    if (to) params.set('to', to)
    if (device && device !== 'all') params.set('device', device)
    const query = params.toString()
    return request(`/v1/reports/menu-usage${query ? `?${query}` : ''}`)
  },
  sessionEvents: (sessionId) => request(`/v1/sessions/${sessionId}/events`),
  sessionReplay: (sessionId) => request(`/v1/sessions/${sessionId}/replay`),
  requestScreenshot: (id, device, reason) =>
    request(`/v1/pages/${id}/screenshot-jobs`, { method: 'POST', body: { device, reason } }),
  screenshotJobs: (id) => request(`/v1/pages/${id}/screenshot-jobs`),
  heatmapAggregate: (id, { mode, layoutClass, from, to } = {}) => {
    const params = new URLSearchParams()
    if (mode) params.set('mode', mode)
    if (layoutClass && layoutClass !== 'all') params.set('layoutClass', layoutClass)
    if (from) params.set('from', from)
    if (to) params.set('to', to)
    return request(`/v1/pages/${id}/heatmap-aggregate?${params}`)
  },
  pageScreenshot: (id, { device, layoutClass, asOf } = {}) => {
    const params = new URLSearchParams()
    if (device && device !== 'all') params.set('device', device)
    if (layoutClass && layoutClass !== 'all') params.set('layoutClass', layoutClass)
    if (asOf) params.set('asOf', asOf)
    const query = params.toString()
    return `${BASE}/v1/pages/${id}/screenshot${query ? `?${query}` : ''}`
  },

  monitors: () => request('/v1/synthetic/monitors'),
  monitor: (id, range) =>
    request(`/v1/synthetic/monitors/${id}${range && range !== 'all' ? `?range=${range}` : ''}`),
  createMonitor: (body) => request('/v1/synthetic/monitors', { method: 'POST', body }),
  updateMonitor: (id, body) =>
    request(`/v1/synthetic/monitors/${id}`, { method: 'PATCH', body }),
  deleteMonitor: (id) => request(`/v1/synthetic/monitors/${id}`, { method: 'DELETE' }),
  runMonitor: (id) => request(`/v1/synthetic/monitors/${id}/run`, { method: 'POST' }),

  runs: ({ monitorId, status, from } = {}) => {
    const params = new URLSearchParams()
    if (monitorId) params.set('monitorId', monitorId)
    if (status) params.set('status', status)
    if (from) params.set('from', from)
    return request(`/v1/synthetic/runs?${params}`)
  },
  requestReport: (runId) => request(`/v1/synthetic/runs/${runId}/report`, { method: 'POST' }),
  analyze: (body) => request('/v1/synthetic/analyze', { method: 'POST', body }),
  analyzeJobs: () => request('/v1/synthetic/analyze'),
  reports: ({ device, from } = {}) => {
    const params = new URLSearchParams()
    if (device && device !== 'all') params.set('device', device)
    if (from) params.set('from', from)
    return request(`/v1/synthetic/reports?${params}`)
  },
  report: (id) => request(`/v1/synthetic/reports/${id}`),

  insights: () => request('/v1/insights'),
  createInsight: (body) => request('/v1/insights', { method: 'POST', body }),
  deleteInsight: (id) => request(`/v1/insights/${id}`, { method: 'DELETE' }),
  createInsightShare: (id, body) =>
    request(`/v1/insights/${id}/shares`, { method: 'POST', body }),
  insightShares: (id) => request(`/v1/insights/${id}/shares`),
  revokeInsightShare: (id, shareId) =>
    request(`/v1/insights/${id}/shares/${shareId}`, { method: 'DELETE' }),
  publicInsight: (token) => request(`/v1/public/insights/${token}/data`),
  publicInsightScreenshot: (token) => `${BASE}/v1/public/insights/${token}/screenshot`,

  surveys: () => request('/v1/feedback/surveys'),
  createSurvey: (body) => request('/v1/feedback/surveys', { method: 'POST', body }),
  updateSurvey: (id, body) => request(`/v1/feedback/surveys/${id}`, { method: 'PATCH', body }),
  deleteSurvey: (id) => request(`/v1/feedback/surveys/${id}`, { method: 'DELETE' }),
  responses: ({ surveyId } = {}) =>
    request(`/v1/feedback/responses${surveyId ? `?surveyId=${surveyId}` : ''}`),

  project: () => request('/v1/project'),
  updateProject: (body) => request('/v1/project', { method: 'PATCH', body }),
  updateScreenshotRetention: (days) =>
    request('/v1/project/screenshot-retention', { method: 'PATCH', body: { days } }),
  rotateKey: () => request('/v1/project/rotate-key', { method: 'POST' }),
  deleteEvents: () => request('/v1/events', { method: 'DELETE' }),
}
