import { useEffect, useState } from 'react'
import { AlertTriangle, Check, Copy, KeyRound, LogOut, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import PageHeader from '../components/ui/PageHeader'
import { api } from '../lib/api'

const tabs = ['Project', 'Installation', 'Data', 'Profile']

const input =
  'w-full rounded-md border border-line bg-base px-3 py-2 text-[13px] text-ink placeholder:text-muted/50 focus:border-brand focus:outline-none'

function useCopy() {
  const [copied, setCopied] = useState(null)
  async function copy(key, text) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(key)
      setTimeout(() => setCopied(null), 1500)
    } catch {
      /* clipboard not available */
    }
  }
  return { copied, copy }
}

function CodeBlock({ code }) {
  const { copied, copy } = useCopy()
  return (
    <div className="relative rounded-md border border-line bg-base">
      <pre className="overflow-x-auto p-3 pr-10 font-mono text-[11px] leading-relaxed text-muted">
        {code}
      </pre>
      <button
        onClick={() => copy('code', code)}
        className="absolute right-2 top-2 rounded border border-line bg-surface p-1.5 text-muted hover:text-ink"
        aria-label="Copy code"
      >
        {copied === 'code' ? <Check size={12} className="text-lime" /> : <Copy size={12} />}
      </button>
    </div>
  )
}

function ProjectTab({ project, onProjectChange }) {
  const [name, setName] = useState(project.name)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState(null)

  async function save() {
    setSaving(true)
    setError(null)
    try {
      const data = await api.updateProject({ name })
      onProjectChange(data.project)
      setSaved(true)
      setTimeout(() => setSaved(false), 1500)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card className="max-w-xl p-5">
        <h2 className="text-[14px] font-semibold">Project</h2>
        <p className="mt-0.5 text-[12px] text-muted">Nama dan environment yang tampil di dashboard.</p>
        <div className="mt-4 space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">Project name</span>
            <input className={input} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <div>
            <span className="mb-1.5 block text-[12px] font-medium">Environment</span>
            <Badge tone="brand">development</Badge>
          </div>
        </div>
        {error && (
          <p className="mt-3 flex items-center gap-1.5 text-[11px] text-danger">
            <AlertTriangle size={12} /> {error}
          </p>
        )}
        <div className="mt-4 flex items-center gap-2">
          <Button size="sm" onClick={save} disabled={saving}>
            {saving ? 'Saving...' : 'Save changes'}
          </Button>
          {saved && (
            <span className="flex items-center gap-1 text-[11px] text-lime">
              <Check size={12} /> Saved
            </span>
          )}
        </div>
      </Card>

      <Card className="max-w-xl p-5">
        <div className="flex items-center gap-2">
          <KeyRound size={14} className="text-brand" />
          <h2 className="text-[14px] font-semibold">API key</h2>
        </div>
        <p className="mt-0.5 text-[12px] text-muted">
          Dipakai oleh snippet untuk mengirim event ke collector.
        </p>
        <ApiKeyRow apiKey={project.apiKey} onKeyChange={onProjectChange} />
      </Card>
    </div>
  )
}

function ApiKeyRow({ apiKey, onKeyChange }) {
  const { copied, copy } = useCopy()
  const [rotating, setRotating] = useState(false)

  async function rotate() {
    if (!window.confirm('Regenerate API key? Snippet lama tidak akan bisa mengirim event lagi.'))
      return
    setRotating(true)
    try {
      const data = await api.rotateKey()
      onKeyChange(data.project)
    } finally {
      setRotating(false)
    }
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <code className="min-w-0 flex-1 rounded-md border border-line bg-base px-3 py-2 font-mono text-[12px] text-muted">
        {apiKey.slice(0, 10)}
        {'•'.repeat(12)}
      </code>
      <Button variant="outline" size="sm" onClick={() => copy('key', apiKey)}>
        {copied === 'key' ? <Check size={13} className="text-lime" /> : <Copy size={13} />}
        {copied === 'key' ? 'Copied' : 'Copy'}
      </Button>
      <Button variant="outline" size="sm" onClick={rotate} disabled={rotating}>
        {rotating ? 'Rotating...' : 'Regenerate'}
      </Button>
    </div>
  )
}

function InstallationTab({ apiKey }) {
  const snippet = `<script async src="http://localhost:3001/tengok.js"
        data-key="${apiKey}"></script>`
  return (
    <Card className="max-w-2xl p-5">
      <h2 className="text-[14px] font-semibold">Installation</h2>
      <p className="mt-0.5 text-[12px] text-muted">
        Tempel snippet ini sebelum <code className="font-mono">&lt;/head&gt;</code> pada situs yang
        ingin dipantau.
      </p>
      <div className="mt-4">
        <CodeBlock code={snippet} />
      </div>
      <ol className="mt-4 space-y-2 text-[12px] text-muted">
        <li>
          <span className="font-medium text-ink">1.</span> Copy snippet di atas.
        </li>
        <li>
          <span className="font-medium text-ink">2.</span> Tempel di halaman target (atau lewat tag
          manager).
        </li>
        <li>
          <span className="font-medium text-ink">3.</span> Buka halaman, lakukan klik/scroll, lalu
          cek menu Heatmaps.
        </li>
      </ol>
      <div className="mt-4 rounded-md border border-line bg-base/50 px-3 py-2.5 text-[11px] text-muted">
        Coba halaman <span className="font-medium text-ink">Demo site</span> di sidebar untuk
        melihat event masuk secara lokal.
      </div>
    </Card>
  )
}

function DataTab() {
  const [deleting, setDeleting] = useState(false)
  const [deleted, setDeleted] = useState(false)

  async function removeAll() {
    if (!window.confirm('Hapus SEMUA event yang terkumpul? Tindakan ini tidak bisa dibatalkan.'))
      return
    setDeleting(true)
    try {
      await api.deleteEvents()
      setDeleted(true)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="max-w-xl space-y-4">
      <Card className="p-5">
        <h2 className="text-[14px] font-semibold">Data retention</h2>
        <p className="mt-0.5 text-[12px] text-muted">
          Event interaksi disimpan 30 hari secara default, lalu dihapus otomatis.
        </p>
        <div className="mt-3 flex items-center gap-2 text-[12px]">
          <span className="text-muted">Retention</span>
          <Badge>30 days</Badge>
        </div>
      </Card>
      <Card className="border-danger/30 p-5">
        <div className="flex items-center gap-2">
          <ShieldAlert size={14} className="text-danger" />
          <h2 className="text-[14px] font-semibold text-danger">Danger zone</h2>
        </div>
        <p className="mt-0.5 text-[12px] text-muted">
          Menghapus semua event interaksi dan data replay yang telah terkumpul. Tindakan ini tidak bisa dibatalkan.
        </p>
        <div className="mt-3 flex items-center gap-2">
          <Button variant="danger" size="sm" onClick={removeAll} disabled={deleting}>
            <Trash2 size={13} /> {deleting ? 'Deleting...' : 'Delete all events'}
          </Button>
          {deleted && (
            <span className="flex items-center gap-1 text-[11px] text-lime">
              <Check size={12} /> All events deleted
            </span>
          )}
        </div>
      </Card>
    </div>
  )
}

function ProfileTab() {
  const [signingOut, setSigningOut] = useState(false)

  async function signOut() {
    setSigningOut(true)
    try {
      await api.logout()
    } finally {
      window.location.reload()
    }
  }

  return (
    <Card className="max-w-xl p-5">
      <h2 className="text-[14px] font-semibold">Profile</h2>
      <div className="mt-4 flex items-center gap-3">
        <div className="grid size-11 place-items-center rounded-full bg-gradient-to-br from-brand to-pink text-[13px] font-bold text-white">
          AR
        </div>
        <div>
          <p className="text-[13px] font-medium">Admin</p>
          <p className="text-[11px] text-muted">Single-admin instance</p>
        </div>
        <Badge className="ml-auto" tone="brand">
          admin
        </Badge>
      </div>
      <div className="mt-5">
        <Button variant="outline" size="sm" onClick={signOut} disabled={signingOut}>
          <LogOut size={13} /> {signingOut ? 'Signing out...' : 'Sign out'}
        </Button>
      </div>
    </Card>
  )
}

export default function Settings() {
  const [tab, setTab] = useState('Project')
  const [project, setProject] = useState(null)
  const [state, setState] = useState('loading')

  useEffect(() => {
    let alive = true
    api
      .project()
      .then((data) => {
        if (!alive) return
        setProject(data.project)
        setState('ready')
      })
      .catch(() => {
        if (alive) setState('error')
      })
    return () => {
      alive = false
    }
  }, [])

  return (
    <>
      <PageHeader title="Settings" description="Konfigurasi project, instalasi snippet, dan data." />
      <div className="mb-5 flex gap-1 border-b border-line">
        {tabs.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`-mb-px border-b-2 px-3 py-2 text-[12px] font-medium transition-colors ${
              tab === t ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {state === 'loading' && <Card className="h-40 max-w-xl animate-pulse p-5" />}

      {state === 'error' && (
        <Card className="flex max-w-xl flex-col items-start gap-2 border-danger/30 p-5">
          <p className="flex items-center gap-2 text-[13px] font-medium">
            <AlertTriangle size={14} className="text-danger" /> Gagal memuat project
          </p>
          <p className="text-[12px] text-muted">
            Pastikan API berjalan dan sudah di-seed (<code className="font-mono">bun run seed</code>).
          </p>
          <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
            <RefreshCw size={13} /> Retry
          </Button>
        </Card>
      )}

      {state === 'ready' && project && (
        <>
          {tab === 'Project' && <ProjectTab project={project} onProjectChange={setProject} />}
          {tab === 'Installation' && <InstallationTab apiKey={project.apiKey} />}
          {tab === 'Data' && <DataTab />}
          {tab === 'Profile' && <ProfileTab />}
        </>
      )}
    </>
  )
}
