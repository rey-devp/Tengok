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

export const api = {
  me: () => fetch(BASE + '/auth/me').then((r) => r.json()),
  login: (password) => request('/auth/login', { method: 'POST', body: { password } }),
  logout: () => request('/auth/logout', { method: 'POST' }),

  overview: () => request('/v1/overview'),
  pages: () => request('/v1/pages'),
  pageEvents: (id, { type, device, from, to, limit } = {}) => {
    const params = new URLSearchParams()
    if (type) params.set('type', type)
    if (device && device !== 'all') params.set('device', device)
    if (from) params.set('from', from)
    if (to) params.set('to', to)
    if (limit) params.set('limit', limit)
    return request(`/v1/pages/${id}/events?${params}`)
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

  project: () => request('/v1/project'),
  updateProject: (body) => request('/v1/project', { method: 'PATCH', body }),
  rotateKey: () => request('/v1/project/rotate-key', { method: 'POST' }),
  deleteEvents: () => request('/v1/events', { method: 'DELETE' }),
}
