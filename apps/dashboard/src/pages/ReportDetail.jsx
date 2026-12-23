import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, Printer, RefreshCw } from 'lucide-react'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import ReportPaper from '../components/report/ReportPaper'
import { api } from '../lib/api'

export default function ReportDetail() {
  const { reportId } = useParams()
  const [report, setReport] = useState(null)
  const [state, setState] = useState('loading')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let alive = true
    setState('loading')
    api
      .report(reportId)
      .then((data) => {
        if (!alive) return
        setReport(data.report)
        setState('ready')
      })
      .catch(() => {
        if (alive) setState('error')
      })
    return () => {
      alive = false
    }
  }, [reportId, reloadKey])

  return (
    <>
      <div className="mb-4 flex items-center justify-between print:hidden">
        <Link
          to="/synthetic/reports"
          className="inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-ink"
        >
          <ArrowLeft size={13} /> Reports
        </Link>
        <Button variant="outline" size="sm" onClick={() => window.print()}>
          <Printer size={13} /> Print / Save as PDF
        </Button>
      </div>

      {state === 'loading' && <Card className="mx-auto h-96 max-w-[860px] animate-pulse" />}

      {state === 'error' && (
        <Card className="mx-auto flex max-w-[860px] flex-col items-center gap-3 border-danger/30 p-10 text-center">
          <AlertTriangle size={20} className="text-danger" />
          <p className="text-[13px] font-medium">Report tidak ditemukan atau API tidak berjalan</p>
          <Button variant="outline" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw size={13} /> Retry
          </Button>
        </Card>
      )}

      {state === 'ready' && report && <ReportPaper report={report} />}
    </>
  )
}
