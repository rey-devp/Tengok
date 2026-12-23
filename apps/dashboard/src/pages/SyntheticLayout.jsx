import { NavLink, Outlet } from 'react-router-dom'
import PageHeader from '../components/ui/PageHeader'

const tabs = [
  { to: '/synthetic/scenarios', label: 'Scenarios' },
  { to: '/synthetic/monitoring', label: 'Monitoring' },
  { to: '/synthetic/reports', label: 'Reports' },
  { to: '/synthetic/analyze', label: 'Analyze' },
]

export default function SyntheticLayout() {
  return (
    <>
      <PageHeader
        title="Synthetic Monitoring"
        description="Pengecekan terjadwal yang mensimulasikan pengunjung: kelola skenario, pantau hasil, dan analisa performa halaman."
      />
      <div className="mb-5 flex gap-1 border-b border-line">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              `-mb-px border-b-2 px-3 py-2 text-[12px] font-medium transition-colors ${
                isActive
                  ? 'border-brand text-ink'
                  : 'border-transparent text-muted hover:text-ink'
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </div>
      <Outlet />
    </>
  )
}
