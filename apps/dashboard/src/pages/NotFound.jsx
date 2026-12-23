import { Link } from 'react-router-dom'
import Button from '../components/ui/Button'

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <p className="font-mono text-[56px] font-bold leading-none text-brand">404</p>
      <h1 className="mt-3 text-[18px] font-bold">Halaman tidak ditemukan</h1>
      <p className="mt-1 text-[13px] text-muted">
        Mungkin sudah dihapus, atau URL-nya salah ketik.
      </p>
      <Button as={Link} to="/" className="mt-5">
        Kembali ke Overview
      </Button>
    </div>
  )
}
