import { useState } from 'react'
import Logo from '../components/ui/Logo'
import { api } from '../lib/api'

export default function Login({ onSuccess }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await api.login(password)
      onSuccess?.()
    } catch (err) {
      setError(
        err.message === 'invalid_password'
          ? 'Password salah.'
          : 'Tidak bisa terhubung ke API. Pastikan collector berjalan.',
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
          <h1 className="mt-3 text-[18px] font-bold tracking-tight">Sign in to Tengok</h1>
          <p className="mt-1 text-[12px] text-muted">
            Behavior analytics tanpa kompromi privasi.
          </p>
        </div>

        <form className="space-y-3" onSubmit={onSubmit}>
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">Admin password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoFocus
              required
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
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <p className="mt-5 text-center text-[11px] text-muted">
          Self-hosted · open source · tanpa data keluar dari server Anda
        </p>
      </div>
    </div>
  )
}
