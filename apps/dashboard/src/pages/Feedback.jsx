import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  MessageSquareText,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import PageHeader from '../components/ui/PageHeader'
import { api } from '../lib/api'
import { timeAgo } from '../lib/format'

const inputCls =
  'w-full rounded-md border border-line bg-base px-3 py-2 text-[13px] text-ink placeholder:text-muted/50 focus:border-brand focus:outline-none'
const selectCls =
  'rounded-md border border-line bg-base px-2 py-1.5 text-[12px] text-ink focus:border-brand focus:outline-none'

function emptyQuestion() {
  return { id: `q${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`, type: 'rating', label: '', options: [] }
}

function fmtDateTime(iso) {
  return new Date(iso).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function Feedback() {
  const navigate = useNavigate()
  const [surveys, setSurveys] = useState([])
  const [responses, setResponses] = useState([])
  const [state, setState] = useState('loading')
  const [reloadKey, setReloadKey] = useState(0)
  const [responseSurveyId, setResponseSurveyId] = useState('')
  const [expandedResponseId, setExpandedResponseId] = useState(null)

  const [editingId, setEditingId] = useState(null)
  const [title, setTitle] = useState('')
  const [enabled, setEnabled] = useState(true)
  const [questions, setQuestions] = useState([emptyQuestion()])
  const [optionsText, setOptionsText] = useState({})
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [showForm, setShowForm] = useState(false)

  useEffect(() => {
    let alive = true
    setState('loading')
    Promise.all([api.surveys(), api.responses({ surveyId: responseSurveyId || undefined })])
      .then(([surveyData, responseData]) => {
        if (!alive) return
        setSurveys(surveyData.surveys)
        setResponses(responseData.responses)
        setState('ready')
      })
      .catch(() => {
        if (alive) setState('error')
      })
    return () => {
      alive = false
    }
  }, [reloadKey, responseSurveyId])

  const questionLabel = (surveyId, qid) => {
    const survey = surveys.find((s) => s.id === surveyId)
    return survey?.questions?.find((q) => q.id === qid)?.label ?? qid
  }

  function startCreate() {
    setEditingId(null)
    setTitle('')
    setEnabled(true)
    setQuestions([emptyQuestion()])
    setOptionsText({})
    setFormError(null)
    setShowForm(true)
  }

  function startEdit(survey) {
    setEditingId(survey.id)
    setTitle(survey.title)
    setEnabled(survey.enabled)
    setQuestions(
      (survey.questions ?? []).map((q) => ({
        id: q.id,
        type: q.type,
        label: q.label,
        options: q.options ?? [],
      })),
    )
    setOptionsText(
      Object.fromEntries(
        (survey.questions ?? []).map((q) => [q.id, (q.options ?? []).join(', ')]),
      ),
    )
    setFormError(null)
    setShowForm(true)
  }

  async function saveSurvey() {
    setSaving(true)
    setFormError(null)
    try {
      const payload = {
        title,
        enabled,
        questions: questions.map((q) => ({
          id: q.id,
          type: q.type,
          label: q.label,
          options:
            q.type === 'choice'
              ? (optionsText[q.id] ?? '')
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
              : [],
        })),
      }
      if (editingId) await api.updateSurvey(editingId, payload)
      else await api.createSurvey(payload)
      setShowForm(false)
      setReloadKey((k) => k + 1)
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function removeSurvey(survey) {
    if (!window.confirm(`Hapus survei "${survey.title}"? Semua respons ikut terhapus.`)) return
    try {
      await api.deleteSurvey(survey.id)
      setReloadKey((k) => k + 1)
    } catch {
      /* keep list */
    }
  }

  return (
    <>
      <PageHeader
        title="Feedback"
        description="Survei singkat untuk mengetahui alasan pengguna bertindak."
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
              <RefreshCw size={13} /> Refresh
            </Button>
            <Button size="sm" onClick={startCreate}>
              <Plus size={14} /> New survey
            </Button>
          </>
        }
      />

      {showForm && (
        <Card className="mb-4 p-5">
          <h2 className="mb-3 text-[14px] font-semibold">
            {editingId ? 'Edit survey' : 'New survey'}
          </h2>
          <div className="grid gap-3 md:grid-cols-[1fr_auto]">
            <label className="block">
              <span className="mb-1.5 block text-[12px] font-medium">Judul</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} placeholder="Seberapa membantu halaman ini?" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[12px] font-medium">Status</span>
              <select value={enabled ? 'enabled' : 'disabled'} onChange={(e) => setEnabled(e.target.value === 'enabled')} className={selectCls}>
                <option value="enabled">Enabled</option>
                <option value="disabled">Disabled</option>
              </select>
            </label>
          </div>

          <div className="mt-4 space-y-3">
            {questions.map((q, index) => (
              <div key={q.id} className="rounded-md border border-line bg-base/50 p-3">
                <div className="grid gap-2 md:grid-cols-[1fr_150px_auto]">
                  <input
                    value={q.label}
                    onChange={(e) =>
                      setQuestions((qs) => qs.map((x) => (x.id === q.id ? { ...x, label: e.target.value } : x)))
                    }
                    placeholder={`Pertanyaan ${index + 1}`}
                    className={inputCls}
                  />
                  <select
                    value={q.type}
                    onChange={(e) =>
                      setQuestions((qs) => qs.map((x) => (x.id === q.id ? { ...x, type: e.target.value } : x)))
                    }
                    className={selectCls}
                    aria-label="Tipe pertanyaan"
                  >
                    <option value="rating">Rating 1–5</option>
                    <option value="choice">Pilihan</option>
                    <option value="text">Teks</option>
                  </select>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Hapus pertanyaan"
                    disabled={questions.length === 1}
                    onClick={() => setQuestions((qs) => qs.filter((x) => x.id !== q.id))}
                  >
                    <Trash2 size={13} />
                  </Button>
                </div>
                {q.type === 'choice' && (
                  <input
                    value={optionsText[q.id] ?? ''}
                    onChange={(e) => setOptionsText((o) => ({ ...o, [q.id]: e.target.value }))}
                    placeholder="Opsi dipisahkan koma, mis. Cepat, Lambat, Bingung"
                    className={`${inputCls} mt-2`}
                  />
                )}
              </div>
            ))}
          </div>

          <Button variant="outline" size="sm" className="mt-3" onClick={() => setQuestions((qs) => [...qs, emptyQuestion()])}>
            <Plus size={13} /> Tambah pertanyaan
          </Button>

          {formError && <p className="mt-2 text-[11px] text-danger">{formError}</p>}
          <div className="mt-4 flex gap-2">
            <Button size="sm" onClick={saveSurvey} disabled={saving || !title.trim()}>
              {saving ? 'Saving…' : 'Save survey'}
            </Button>
            <Button variant="outline" size="sm" onClick={() => setShowForm(false)}>
              Cancel
            </Button>
          </div>
        </Card>
      )}

      {state === 'loading' && (
        <div className="space-y-2">
          <Card className="h-16 animate-pulse" />
          <Card className="h-40 animate-pulse" />
        </div>
      )}

      {state === 'error' && (
        <Card className="flex flex-col items-center gap-3 border-danger/30 p-10 text-center">
          <AlertTriangle size={20} className="text-danger" />
          <p className="text-[13px] font-medium">Tidak bisa memuat feedback</p>
          <Button variant="outline" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw size={13} /> Retry
          </Button>
        </Card>
      )}

      {state === 'ready' && (
        <>
          <div className="mb-4 space-y-2">
            {surveys.length === 0 && (
              <Card className="flex flex-col items-center gap-2 p-8 text-center">
                <MessageSquareText size={18} className="text-muted" />
                <p className="text-[13px] font-medium">Belum ada survei</p>
                <p className="max-w-md text-[12px] text-muted">
                  Buat survei pertama, lalu pasang snippet feedback pada situs target.
                </p>
              </Card>
            )}
            {surveys.map((survey) => (
              <Card key={survey.id} className="flex flex-wrap items-center gap-3 p-4">
                <span className="grid size-8 place-items-center rounded-md bg-brand/15 text-brand">
                  <MessageSquareText size={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold">{survey.title}</p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {(survey.questions ?? []).length} pertanyaan · {survey.responseCount} respons ·
                    diperbarui {timeAgo(survey.updatedAt)}
                  </p>
                </div>
                <Badge tone={survey.enabled ? 'lime' : 'default'}>
                  {survey.enabled ? 'Enabled' : 'Disabled'}
                </Badge>
                <Button variant="outline" size="sm" onClick={() => startEdit(survey)}>
                  Edit
                </Button>
                <Button variant="ghost" size="sm" aria-label="Hapus survei" onClick={() => removeSurvey(survey)}>
                  <Trash2 size={13} />
                </Button>
              </Card>
            ))}
          </div>

          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">Respons</h2>
            <select
              value={responseSurveyId}
              onChange={(e) => setResponseSurveyId(e.target.value)}
              className={selectCls}
              aria-label="Filter survei"
            >
              <option value="">Semua survei</option>
              {surveys.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </div>

          {responses.length === 0 ? (
            <Card className="p-8 text-center text-[12px] text-muted">
              Belum ada respons. Pasang snippet feedback pada halaman target lalu kirim jawaban dari widget.
            </Card>
          ) : (
            <div className="space-y-2">
              {responses.map((r) => {
                const expanded = expandedResponseId === r.id
                return (
                  <Card key={r.id} className="p-4">
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-3 text-left"
                      onClick={() => setExpandedResponseId(expanded ? null : r.id)}
                      aria-expanded={expanded}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[12px] font-medium">
                          {r.surveyTitle ?? 'Survei'}
                        </span>
                        <span className="mt-0.5 block truncate font-mono text-[11px] text-muted">
                          {r.path} · {fmtDateTime(r.createdAt)}
                        </span>
                      </span>
                      {expanded ? (
                        <ChevronDown size={14} className="shrink-0 text-muted" />
                      ) : (
                        <ChevronRight size={14} className="shrink-0 text-muted" />
                      )}
                    </button>
                    {expanded && (
                      <div className="mt-3 border-t border-line pt-3">
                        <dl className="space-y-2">
                          {Object.entries(r.answers ?? {}).map(([qid, value]) => (
                            <div key={qid} className="text-[12px]">
                              <dt className="text-muted">{questionLabel(r.surveyId, qid)}</dt>
                              <dd className="mt-0.5 font-medium">{String(value)}</dd>
                            </div>
                          ))}
                        </dl>
                        {r.sessionId && r.pageId && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="mt-3"
                            onClick={() =>
                              navigate(`/heatmaps/${r.pageId}`, {
                                state: { focusSessionId: r.sessionId },
                              })
                            }
                          >
                            Lihat sesi
                          </Button>
                        )}
                        {r.sessionId && (
                          <p className="mt-2 font-mono text-[10px] text-muted">
                            session · {r.sessionId.slice(0, 8)}
                          </p>
                        )}
                      </div>
                    )}
                  </Card>
                )
              })}
            </div>
          )}
        </>
      )}
    </>
  )
}
