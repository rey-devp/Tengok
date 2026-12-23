import { useEffect, useState } from 'react'
import { Bell, ChevronDown, Search } from 'lucide-react'
import { api } from '../../lib/api'

export default function Topbar() {
  const [projectName, setProjectName] = useState('Tengok Demo Site')

  useEffect(() => {
    let alive = true
    api
      .project()
      .then((data) => {
        if (alive) setProjectName(data.project.name)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-line bg-base/80 px-6 backdrop-blur print:hidden">
      <div className="flex items-center gap-3">
        <button className="flex items-center gap-2 rounded-md border border-line bg-surface px-2.5 py-1.5 text-[13px] font-medium hover:border-muted/40">
          <span className="size-1.5 rounded-full bg-lime" />
          {projectName}
          <ChevronDown size={13} className="text-muted" />
        </button>
        <span className="rounded-full border border-brand/40 bg-brand/10 px-2 py-0.5 text-[11px] font-medium text-brand">
          development
        </span>
      </div>

      <div className="flex items-center gap-2">
        <div className="hidden items-center gap-2 rounded-md border border-line bg-surface px-2.5 py-1.5 text-[12px] text-muted md:flex">
          <Search size={13} />
          Search
          <kbd className="ml-6 rounded border border-line bg-base px-1 font-mono text-[10px]">
            Ctrl K
          </kbd>
        </div>
        <button className="grid size-8 place-items-center rounded-md border border-line bg-surface text-muted hover:text-ink">
          <Bell size={14} />
        </button>
        <div className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-brand to-pink text-[11px] font-bold text-white">
          AR
        </div>
      </div>
    </header>
  )
}
