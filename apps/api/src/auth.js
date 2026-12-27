import { createHash, randomBytes } from 'node:crypto'
import { and, eq, gt, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@tengok/db'
import { sessions, users } from '@tengok/db/schema'

const COOKIE_NAME = 'tengok_session'
const TTL_MS = 7 * 24 * 3600_000 // 7 days

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(128),
})

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
})

export function hashSessionToken(token) {
  return createHash('sha256').update(String(token)).digest('hex')
}

export function normalizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  }
}

function cookieAttrs(maxAge) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return `HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`
}

function tokenFrom(request) {
  const cookie = request.headers.get('cookie') ?? ''
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`))
  return match?.[1] ?? null
}

async function createSession(userId, set) {
  const rawToken = randomBytes(32).toString('hex')
  const tokenHash = hashSessionToken(rawToken)
  const expiresAt = new Date(Date.now() + TTL_MS)
  await db.insert(sessions).values({ tokenHash, userId, expiresAt })
  set.headers['set-cookie'] = `${COOKIE_NAME}=${rawToken}; ${cookieAttrs(TTL_MS / 1000)}`
}

export async function getSessionUser(request) {
  if (!db) return null
  const token = tokenFrom(request)
  if (!token) return null
  const tokenHash = hashSessionToken(token)
  const [row] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())))
    .limit(1)
  return row ? normalizeUser(row) : null
}

export async function isAuthed(request) {
  return Boolean(await getSessionUser(request))
}

export async function guard({ request, set }) {
  if (!db) {
    set.status = 503
    return { error: 'database_not_configured' }
  }
  const user = await getSessionUser(request)
  if (!user) {
    set.status = 401
    return { error: 'unauthorized' }
  }
}

export async function register({ body, set }) {
  if (!db) {
    set.status = 503
    return { error: 'database_not_configured' }
  }

  const parsed = registerSchema.safeParse(body)
  if (!parsed.success) {
    set.status = 422
    return { error: 'invalid_payload', details: parsed.error.issues }
  }

  const { name, email, password } = parsed.data
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1)

  if (existing) {
    set.status = 409
    return { error: 'email_taken' }
  }

  const [countRow] = await db.select({ count: sql`count(*)::int` }).from(users)
  const role = Number(countRow?.count ?? 0) === 0 ? 'admin' : 'member'
  const passwordHash = await Bun.password.hash(password)

  const [user] = await db
    .insert(users)
    .values({ name, email, passwordHash, role })
    .returning({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
    })

  await createSession(user.id, set)
  return { authed: true, user: normalizeUser(user) }
}

export async function login({ body, set }) {
  if (!db) {
    set.status = 503
    return { error: 'database_not_configured' }
  }

  const parsed = loginSchema.safeParse(body)
  if (!parsed.success) {
    set.status = 422
    return { error: 'invalid_payload', details: parsed.error.issues }
  }

  const { email, password } = parsed.data
  const [user] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1)

  if (!user) {
    set.status = 401
    return { error: 'invalid_credentials' }
  }

  const ok = await Bun.password.verify(password, user.passwordHash)
  if (!ok) {
    set.status = 401
    return { error: 'invalid_credentials' }
  }

  await createSession(user.id, set)
  return { authed: true, user: normalizeUser(user) }
}

export async function me({ request }) {
  if (!db) {
    return { authed: false, user: null, hasUsers: false, dbConfigured: false }
  }
  const [countRow] = await db.select({ count: sql`count(*)::int` }).from(users)
  const hasUsers = Number(countRow?.count ?? 0) > 0
  const user = await getSessionUser(request)
  return { authed: Boolean(user), user, hasUsers, dbConfigured: true }
}

export async function logout({ request, set }) {
  if (db) {
    const token = tokenFrom(request)
    if (token) {
      await db.delete(sessions).where(eq(sessions.tokenHash, hashSessionToken(token)))
    }
  }
  set.headers['set-cookie'] = `${COOKIE_NAME}=; ${cookieAttrs(0)}`
  return { ok: true }
}
