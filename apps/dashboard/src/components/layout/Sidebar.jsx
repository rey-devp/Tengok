import { NavLink } from 'react-router-dom'
import {
  Activity,
  Bookmark,
  FlaskConical,
  LayoutDashboard,
  MessageSquareText,
  MousePointerClick,
  Settings,
} from 'lucide-react'
import Logo from '../ui/Logo'

const groups = [
  {
    section: 'Analytics',
    items: [
      { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/heatmaps', label: 'Heatmaps', icon: MousePointerClick },
      { to: '/insights', label: 'Insights', icon: Bookmark },
      { to: '/feedback', label: 'Feedback', icon: MessageSquareText },
    ],
  },
  {
    section: 'Monitoring',
    items: [{ to: '/synthetic', label: 'Synthetic', icon: Activity }],
  },
]

function NavItem({ to, label, icon: Icon, end }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `mb-0.5 flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] font-medium transition-colors ${
          isActive
            ? 'bg-surface2 text-ink'
            : 'text-muted hover:bg-white/5 hover:text-ink'
        }`
      }
    >
      <Icon size={15} strokeWidth={2} />
      {label}
    </NavLink>
  )
}

export default function Sidebar() {
  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-line bg-[#120d1b] print:hidden">
      <div className="flex h-14 items-center gap-2.5 border-b border-line px-5">
        <Logo />
        <span className="text-[15px] font-bold tracking-tight">Tengok</span>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {groups.map((group) => (
          <div key={group.section} className="mb-5">
            <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted/70">
              {group.section}
            </p>
            {group.items.map((item) => (
              <NavItem key={item.to} {...item} />
            ))}
          </div>
        ))}
      </nav>

      <div className="border-t border-line p-3">
        <div className="mb-3 rounded-lg border border-line bg-surface/60 p-3">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-muted">Events</span>
            <span className="font-mono">1.240 / 100k</span>
          </div>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-line">
            <div className="h-full w-[18%] rounded-full bg-brand" />
          </div>
          <p className="mt-1.5 text-[10px] text-muted/70">Resets Jan 1</p>
        </div>
        <NavItem to="/settings" label="Settings" icon={Settings} />
        <NavItem to="/demo" label="Demo site" icon={FlaskConical} />
      </div>
    </aside>
  )
}
