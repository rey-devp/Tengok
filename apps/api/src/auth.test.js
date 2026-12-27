import { describe, expect, test } from 'bun:test'
import { hashSessionToken, loginSchema, normalizeUser, registerSchema } from './auth.js'

describe('auth helpers', () => {
  test('hashSessionToken hashes deterministically and differs per token', () => {
    const a1 = hashSessionToken('tok-a')
    const a2 = hashSessionToken('tok-a')
    const b = hashSessionToken('tok-b')
    expect(a1).toBe(a2)
    expect(a1).not.toBe(b)
    expect(a1.length).toBe(64)
  })

  test('normalizeUser strips sensitive fields', () => {
    const safe = normalizeUser({
      id: 'u1',
      name: 'Alice',
      email: 'alice@example.com',
      role: 'admin',
      passwordHash: 'secret-hash',
    })
    expect(safe).toEqual({
      id: 'u1',
      name: 'Alice',
      email: 'alice@example.com',
      role: 'admin',
    })
  })

  test('registerSchema normalizes email and enforces min password length', () => {
    const ok = registerSchema.safeParse({
      name: '  Alice  ',
      email: '  Alice@Example.COM ',
      password: 'password123',
    })
    expect(ok.success).toBe(true)
    expect(ok.data.name).toBe('Alice')
    expect(ok.data.email).toBe('alice@example.com')

    const shortPw = registerSchema.safeParse({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'short',
    })
    expect(shortPw.success).toBe(false)
  })

  test('loginSchema validates email and password presence', () => {
    const ok = loginSchema.safeParse({
      email: 'User@Example.com',
      password: 'x',
    })
    expect(ok.success).toBe(true)
    expect(ok.data.email).toBe('user@example.com')

    const bad = loginSchema.safeParse({
      email: 'not-an-email',
      password: '',
    })
    expect(bad.success).toBe(false)
  })
})
