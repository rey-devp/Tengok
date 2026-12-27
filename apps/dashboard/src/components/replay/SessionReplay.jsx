import { useEffect, useRef, useState } from 'react'
import Player from 'rrweb-player'
import 'rrweb-player/dist/style.css'
import { AlertTriangle, X } from 'lucide-react'
import Button from '../ui/Button'
import { api } from '../../lib/api'

function fmtBytes(bytes) {
  if (!bytes) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export default function SessionReplay({ sessionId, onClose }) {
  const targetRef = useRef(null)
  const playerRef = useRef(null)
  const [state, setState] = useState('loading')
  const [meta, setMeta] = useState(null)

  useEffect(() => {
    let alive = true
    let player = null
    setState('loading')
    api
      .sessionReplay(sessionId)
      .then((data) => {
        if (!alive || !targetRef.current) return
        setMeta(data.session)
        if (!data.events?.length) {
          setState('error')
          return
        }
        targetRef.current.innerHTML = ''
        player = new Player({
          target: targetRef.current,
          props: {
            events: data.events,
            width: 960,
            height: 540,
            autoPlay: false,
            showController: true,
            skipInactive: true,
            speedOption: [1, 2, 4],
          },
        })
        playerRef.current = player
        setState('ready')
      })
      .catch(() => {
        if (alive) setState('error')
      })
    return () => {
      alive = false
      try {
        player?.$destroy?.()
      } catch {
        /* ignore */
      }
      playerRef.current = null
    }
  }, [sessionId])

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-lg border border-line bg-surface p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[14px] font-semibold">Session replay</h2>
            <p className="mt-0.5 font-mono text-[11px] text-muted">
              {sessionId.slice(0, 8)}
              {meta?.startPath ? ` · ${meta.startPath}` : ''}
              {meta ? ` · ${meta.chunkCount} chunks · ${fmtBytes(meta.totalBytes)}` : ''}
              {meta?.truncated ? ' · truncated' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted hover:text-ink"
            aria-label="Tutup replay"
          >
            <X size={16} />
          </button>
        </div>

        {state === 'loading' && <p className="py-10 text-center text-[12px] text-muted">Memuat replay…</p>}
        {state === 'error' && (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <AlertTriangle size={18} className="text-danger" />
            <p className="text-[12px] text-muted">Replay tidak tersedia atau gagal dimuat.</p>
            <Button variant="outline" size="sm" onClick={onClose}>
              Tutup
            </Button>
          </div>
        )}
        <div ref={targetRef} className="rrweb-player-wrap mx-auto w-fit max-w-full [&_iframe]:max-w-full" />
      </div>
    </div>
  )
}
