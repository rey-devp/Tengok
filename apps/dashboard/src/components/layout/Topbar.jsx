import { useEffect, useState } from 'react'
import { api } from '../../lib/api'

export default function Topbar() {
  const [projectName, setProjectName] = useState('Tengok')
  const [initials, setInitials] = useState('TK')
  const env = import.meta.env.MODE

  useEffect(() => {
    let alive = true
    api
      .project()
      .then((data) => {
        if (alive) setProjectName(data.project.name)
      })
      .catch(() => {})
    api
      .me()
      .then((data) => {
        const name = data?.user?.name?.trim()
        if (alive && name) {
          const parts = name.split(/\s+/).slice(0, 2)
          setInitials(parts.map((p) => p[0]?.toUpperCase() ?? '').join('') || 'TK')
        }
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-line bg-base/80 px-6 backdrop-blur print:hidden">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 rounded-md border border-line bg-surface px-2.5 py-1.5 text-[13px] font-medium">
          <span className="size-1.5 rounded-full bg-lime" />
          {projectName}
        </div>
        <span className="rounded-full border border-brand/40 bg-brand/10 px-2 py-0.5 text-[11px] font-medium text-brand">
          {env}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <div className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-brand to-pink text-[11px] font-bold text-white">
          {initials}
        </div>
      </div>
    </header>
  )
}
