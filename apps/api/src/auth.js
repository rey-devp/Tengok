import { randomUUID } from 'node:crypto'

/**
 * Minimal single-admin auth.
 *
 * Disabled unless ADMIN_PASSWORD is set in the environment - then the
 * dashboard API requires a session cookie obtained from POST /api/auth/login.
 * Sessions live in memory (fine for a self-hosted single instance).
 */
const sessions = new Map()
const TTL_MS = 12 * 3600_000

export function authEnabled() {
  return Boolean(process.env.ADMIN_PASSWORD)
}

function tokenFrom(request) {
  const cookie = request.headers.get('cookie') ?? ''
  const match = cookie.match(/(?:^|;\s*)tengok_admin=([^;]+)/)
  return match?.[1] ?? null
}

export function isAuthed(request) {
  if (!authEnabled()) return true
  const token = tokenFrom(request)
  if (!token) return false
  const expiresAt = sessions.get(token)
  if (!expiresAt) return false
  if (Date.now() > expiresAt) {
    sessions.delete(token)
    return false
  }
  return true
}

export function guard({ request, set }) {
  if (!isAuthed(request)) {
    set.status = 401
    return { error: 'unauthorized' }
  }
}

export async function login({ body, set }) {
  if (!authEnabled()) return { authed: true, authDisabled: true }
  const password = typeof body === 'object' && body ? body.password : null
  if (!password || password !== process.env.ADMIN_PASSWORD) {
    set.status = 401
    return { error: 'invalid_password' }
  }
  const token = randomUUID()
  sessions.set(token, Date.now() + TTL_MS)
  set.headers['set-cookie'] = `tengok_admin=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${TTL_MS / 1000}`
  return { authed: true }
}

export function me({ request }) {
  return { authed: isAuthed(request), authDisabled: !authEnabled() }
}

export function logout({ request, set }) {
  const token = tokenFrom(request)
  if (token) sessions.delete(token)
  set.headers['set-cookie'] = 'tengok_admin=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0'
  return { ok: true }
}
