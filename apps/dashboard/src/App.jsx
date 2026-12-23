import { lazy, Suspense, useEffect, useState } from 'react'
import { Route, Routes } from 'react-router-dom'
import AppLayout from './components/layout/AppLayout'
import { api } from './lib/api'
import Login from './pages/Login'

const Overview = lazy(() => import('./pages/Overview'))
const Synthetic = lazy(() => import('./pages/Synthetic'))
const SyntheticNew = lazy(() => import('./pages/SyntheticNew'))
const SyntheticDetail = lazy(() => import('./pages/SyntheticDetail'))
const Heatmaps = lazy(() => import('./pages/Heatmaps'))
const HeatmapDetail = lazy(() => import('./pages/HeatmapDetail'))
const Settings = lazy(() => import('./pages/Settings'))
const Demo = lazy(() => import('./pages/Demo'))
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
      .catch(() => setAuth({ authed: true, authDisabled: true, offline: true }))
  }, [])

  if (!auth) {
    return (
      <div className="grid h-screen place-items-center text-[13px] text-muted">Memuat...</div>
    )
  }

  if (!auth.authed && !auth.authDisabled) {
    return <Login onSuccess={() => setAuth({ authed: true })} />
  }

  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Overview />} />
          <Route path="/synthetic" element={<Synthetic />} />
          <Route path="/synthetic/new" element={<SyntheticNew />} />
          <Route path="/synthetic/:id" element={<SyntheticDetail />} />
          <Route path="/heatmaps" element={<Heatmaps />} />
          <Route path="/heatmaps/:pageId" element={<HeatmapDetail />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/demo" element={<Demo />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  )
}
