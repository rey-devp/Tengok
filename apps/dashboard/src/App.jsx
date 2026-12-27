import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './components/layout/AppLayout'
import { api } from './lib/api'
import Login from './pages/Login'

const Overview = lazy(() => import('./pages/Overview'))
const SyntheticLayout = lazy(() => import('./pages/SyntheticLayout'))
const Scenarios = lazy(() => import('./pages/Scenarios'))
const ScenarioNew = lazy(() => import('./pages/ScenarioNew'))
const Monitoring = lazy(() => import('./pages/Monitoring'))
const SyntheticDetail = lazy(() => import('./pages/SyntheticDetail'))
const Reports = lazy(() => import('./pages/Reports'))
const ReportDetail = lazy(() => import('./pages/ReportDetail'))
const Analyze = lazy(() => import('./pages/Analyze'))
const Heatmaps = lazy(() => import('./pages/Heatmaps'))
const HeatmapDetail = lazy(() => import('./pages/HeatmapDetail'))
const MenuUsage = lazy(() => import('./pages/MenuUsage'))
const Insights = lazy(() => import('./pages/Insights'))
const Feedback = lazy(() => import('./pages/Feedback'))
const SharedInsight = lazy(() => import('./pages/SharedInsight'))
const Settings = lazy(() => import('./pages/Settings'))
const NotFound = lazy(() => import('./pages/NotFound'))

function PageFallback() {
  return (
    <div className="flex items-center gap-2 py-24 text-[13px] text-muted">
      <span className="size-2 animate-pulse rounded-full bg-brand" /> Memuat halaman...
    </div>
  )
}

export default function App() {
  const [auth, setAuth] = useState(null)

  useEffect(() => {
    api
      .me()
      .then(setAuth)
      .catch(() => setAuth({ authed: false, offline: true }))
  }, [])

  if (!auth) {
    return (
      <div className="grid h-screen place-items-center text-[13px] text-muted">Memuat...</div>
    )
  }

  if (!auth.authed) {
    if (window.location.pathname.startsWith('/shared/insights/')) {
      return (
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/shared/insights/:token" element={<SharedInsight />} />
          </Routes>
        </Suspense>
      )
    }
    return (
      <Login
        hasUsers={auth.hasUsers ?? true}
        onSuccess={(user) => setAuth({ authed: true, user, hasUsers: true })}
      />
    )
  }

  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/shared/insights/:token" element={<SharedInsight />} />
        <Route element={<AppLayout />}>
          <Route index element={<Overview />} />
          <Route path="/insights" element={<Insights />} />
          <Route path="/feedback" element={<Feedback />} />
          <Route path="/synthetic" element={<SyntheticLayout />}>
            <Route index element={<Navigate to="scenarios" replace />} />
            <Route path="scenarios" element={<Scenarios />} />
            <Route path="scenarios/new" element={<ScenarioNew />} />
            <Route path="monitoring" element={<Monitoring />} />
            <Route path="monitoring/:id" element={<SyntheticDetail />} />
            <Route path="reports" element={<Reports />} />
            <Route path="reports/:reportId" element={<ReportDetail />} />
            <Route path="analyze" element={<Analyze />} />
          </Route>
          <Route path="/heatmaps" element={<Heatmaps />} />
          <Route path="/heatmaps/:pageId" element={<HeatmapDetail />} />
          <Route path="/menu-usage" element={<MenuUsage />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  )
}
