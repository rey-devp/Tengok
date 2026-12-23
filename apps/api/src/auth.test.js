import { afterEach, describe, expect, test } from 'bun:test'
import { authEnabled, isAuthed, login, logout, me } from './auth.js'

function fakeRequest(cookie) {
  return { headers: new Headers(cookie ? { cookie } : {}) }
}

function fakeSet() {
  return { status: 200, headers: {} }
}

afterEach(() => {
  delete process.env.ADMIN_PASSWORD
})

describe('auth', () => {
  test('disabled when ADMIN_PASSWORD is not set', () => {
    expect(authEnabled()).toBe(false)
    expect(isAuthed(fakeRequest())).toBe(true)
    expect(me({ request: fakeRequest() })).toEqual({ authed: true, authDisabled: true })
  })

  test('rejects a wrong password', async () => {
    process.env.ADMIN_PASSWORD = 'secret'
    const set = fakeSet()
    const result = await login({ body: { password: 'nope' }, set })
    expect(set.status).toBe(401)
    expect(result.error).toBe('invalid_password')
  })

  test('login grants access and logout revokes it', async () => {
    process.env.ADMIN_PASSWORD = 'secret'
    const set = fakeSet()
    const result = await login({ body: { password: 'secret' }, set })
    expect(result.authed).toBe(true)

    const cookie = set.headers['set-cookie'].split(';')[0]
    expect(isAuthed(fakeRequest(cookie))).toBe(true)
    expect(isAuthed(fakeRequest())).toBe(false)

    logout({ request: fakeRequest(cookie), set: fakeSet() })
    expect(isAuthed(fakeRequest(cookie))).toBe(false)
  })
})
