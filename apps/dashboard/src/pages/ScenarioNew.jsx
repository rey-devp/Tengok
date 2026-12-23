import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, Monitor, Smartphone } from 'lucide-react'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import PageHeader from '../components/ui/PageHeader'
import { api } from '../lib/api'

const input =
  'w-full rounded-md border border-line bg-base px-3 py-2 text-[13px] text-ink placeholder:text-muted/50 focus:border-brand focus:outline-none'

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12px] font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted">{hint}</span>}
    </label>
  )
}

export default function SyntheticNew() {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [url, setUrl] = useState('https://')
  const [interval, setInterval] = useState('300')
  const [device, setDevice] = useState('desktop')
  const [enabled, setEnabled] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  async function onSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const { monitor } = await api.createMonitor({
        name,
        url,
        intervalSec: Number(interval),
        device,
        enabled,
      })
      navigate(`/synthetic/monitoring/${monitor.id}`)
    } catch (err) {
      setError(err.message)
      setSubmitting(false)
    }
  }

  return (
    <>
      <PageHeader
        title="New scenario"
        description="Daftarkan URL yang akan dicek secara terjadwal oleh synthetic runner."
      />

      <Card className="max-w-xl p-5">
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label="Name">
            <input
              className={input}
              placeholder="Homepage"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </Field>

          <Field label="URL" hint="Harus bisa diakses publik agar runner dapat membukanya.">
            <input
              type="url"
              className={`${input} font-mono`}
              placeholder="https://example.com/"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              required
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Interval">
              <select
                className={input}
                value={interval}
                onChange={(e) => setInterval(e.target.value)}
              >
                <option value="300">Every 5 minutes</option>
                <option value="900">Every 15 minutes</option>
                <option value="3600">Every hour</option>
              </select>
            </Field>
            <Field label="Device">
              <div className="flex rounded-md border border-line bg-base p-0.5">
                {[
                  { v: 'desktop', label: 'Desktop', icon: Monitor },
                  { v: 'mobile', label: 'Mobile', icon: Smartphone },
                ].map(({ v, label, icon: Icon }) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setDevice(v)}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded px-2 py-1.5 text-[12px] font-medium transition-colors ${
                      device === v ? 'bg-surface2 text-ink' : 'text-muted hover:text-ink'
                    }`}
                  >
                    <Icon size={13} /> {label}
                  </button>
                ))}
              </div>
            </Field>
          </div>

          <div className="flex items-center justify-between rounded-md border border-line bg-base/50 px-3 py-2.5">
            <div>
              <p className="text-[12px] font-medium">Enabled</p>
              <p className="text-[11px] text-muted">Mulai cek setiap interval setelah dibuat.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              onClick={() => setEnabled(!enabled)}
              className={`relative h-5 w-9 rounded-full transition-colors ${
                enabled ? 'bg-brand' : 'bg-line'
              }`}
            >
              <span
                className={`absolute top-0.5 size-4 rounded-full bg-white transition-all ${
                  enabled ? 'left-[18px]' : 'left-0.5'
                }`}
              />
            </button>
          </div>

          <div className="rounded-md border border-line bg-base/50 px-3 py-2.5 text-[11px] text-muted">
            <span className="font-medium text-ink">Threshold: </span>
            Down jika HTTP ≥ 400 atau timeout &gt; 30s · Degraded jika latency &gt; 3s atau LCP &gt;
            2.5s.
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-[12px] text-danger">
              <AlertTriangle size={13} /> {error}
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create monitor'}
            </Button>
            <Button as={Link} to="/synthetic/scenarios" variant="outline">
              Cancel
            </Button>
          </div>
        </form>
      </Card>
    </>
  )
}
