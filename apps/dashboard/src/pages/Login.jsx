import { useState } from 'react'
import Logo from '../components/ui/Logo'
import { api } from '../lib/api'

const ERROR_MESSAGES = {
  invalid_credentials: 'Email atau password salah.',
  email_taken: 'Email sudah terdaftar.',
  invalid_payload: 'Periksa kembali data yang diisi (password minimal 8 karakter).',
  database_not_configured: 'DATABASE_URL belum dikonfigurasi pada server.',
}

export default function Login({ hasUsers = true, onSuccess }) {
  const [mode, setMode] = useState(hasUsers ? 'login' : 'register')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const isRegister = mode === 'register'

  async function onSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const res = isRegister
        ? await api.register({ name, email, password })
        : await api.login({ email, password })
      onSuccess?.(res.user)
    } catch (err) {
      setError(
        ERROR_MESSAGES[err.message] ??
          'Tidak bisa terhubung ke API. Pastikan server berjalan.',
      )
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-base px-4">
      <div className="pointer-events-none absolute -top-40 left-1/2 size-[480px] -translate-x-1/2 rounded-full bg-brand/25 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-40 right-1/4 size-[360px] rounded-full bg-pink/15 blur-[120px]" />

      <div className="relative w-full max-w-sm rounded-xl border border-line bg-surface p-7 shadow-2xl shadow-black/40">
        <div className="mb-6 flex flex-col items-center text-center">
          <Logo size="lg" />
          <h1 className="mt-3 text-[18px] font-bold tracking-tight">
            {isRegister ? 'Create your account' : 'Sign in to Tengok'}
          </h1>
          <p className="mt-1 text-[12px] text-muted">
            {!hasUsers && isRegister
              ? 'Akun pertama otomatis menjadi admin.'
              : 'Behavior analytics tanpa kompromi privasi.'}
          </p>
        </div>

        <form className="space-y-3" onSubmit={onSubmit}>
          {isRegister && (
            <label className="block">
              <span className="mb-1.5 block text-[12px] font-medium">Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama lengkap"
                autoFocus
                required
                minLength={2}
                className="w-full rounded-md border border-line bg-base px-3 py-2 text-[13px] placeholder:text-muted/50 focus:border-brand focus:outline-none"
              />
            </label>
          )}

          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoFocus={!isRegister}
              required
              className="w-full rounded-md border border-line bg-base px-3 py-2 text-[13px] placeholder:text-muted/50 focus:border-brand focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isRegister ? 'Minimal 8 karakter' : '••••••••'}
              required
              minLength={isRegister ? 8 : 1}
              className="w-full rounded-md border border-line bg-base px-3 py-2 text-[13px] placeholder:text-muted/50 focus:border-brand focus:outline-none"
            />
          </label>

          {error && (
            <p className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-[12px] text-danger">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 flex w-full items-center justify-center rounded-md border border-brand bg-brand px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-brand/85 disabled:opacity-60"
          >
            {submitting
              ? isRegister
                ? 'Creating account...'
                : 'Signing in...'
              : isRegister
                ? 'Create account'
                : 'Sign in'}
          </button>
        </form>

        <div className="mt-4 text-center text-[12px] text-muted">
          {isRegister ? (
            <>
              Sudah punya akun?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login')
                  setError(null)
                }}
                className="font-medium text-brand hover:underline"
              >
                Sign in
              </button>
            </>
          ) : (
            <>
              Belum punya akun?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register')
                  setError(null)
                }}
                className="font-medium text-brand hover:underline"
              >
                Buat akun
              </button>
            </>
          )}
        </div>

        <p className="mt-5 text-center text-[11px] text-muted">
          Self-hosted · open source · tanpa data keluar dari server Anda
        </p>
      </div>
    </div>
  )
}
