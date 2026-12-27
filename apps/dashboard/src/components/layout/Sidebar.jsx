import { NavLink } from 'react-router-dom'
import {
  Activity,
  BarChart3,
  Bookmark,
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
      { to: '/menu-usage', label: 'Menu Usage', icon: BarChart3 },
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
        <NavItem to="/settings" label="Settings" icon={Settings} />
      </div>
    </aside>
  )
}
