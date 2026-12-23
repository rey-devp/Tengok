import { useEffect, useState } from 'react'
import { ShoppingCart, Star } from 'lucide-react'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import PageHeader from '../components/ui/PageHeader'

const SDK_SRC = 'http://localhost:3001/tengok.js'
const SDK_KEY = 'tk_live_a1b2c3d4e5f6'

const products = [
  { name: 'Heatmap Starter', price: 'Rp 49.000', rating: 4.8 },
  { name: 'Synthetic Pro', price: 'Rp 99.000', rating: 4.6 },
  { name: 'Session Bundle', price: 'Rp 149.000', rating: 4.9 },
]

export default function Demo() {
  const [cart, setCart] = useState(0)
  const [tracking, setTracking] = useState(false)

  useEffect(() => {
    if (!tracking) return
    if (document.querySelector(`script[src="${SDK_SRC}"]`)) return
    const s = document.createElement('script')
    s.src = SDK_SRC
    s.async = true
    s.dataset.key = SDK_KEY
    document.head.appendChild(s)
  }, [tracking])

  return (
    <>
      <PageHeader
        title="Demo site"
        description="Halaman contoh untuk menguji SDK: klik, scroll, dan gerakkan mouse di sini, lalu lihat hasilnya di Heatmaps."
        actions={<Badge tone="brand">sdk test page</Badge>}
      />

      <Card className="mb-4 flex flex-wrap items-center justify-between gap-3 border-brand/30 bg-brand/5 p-4">
        <p className="text-[12px] text-muted">
          Aktifkan tracking untuk memuat SDK dari collector lokal, lalu interaksi di halaman ini
          akan terekam.
        </p>
        <Button
          size="sm"
          variant={tracking ? 'outline' : 'primary'}
          onClick={() => setTracking((t) => !t)}
        >
          {tracking ? 'Tracking active' : 'Enable tracking'}
        </Button>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        {products.map((p) => (
          <Card key={p.name} className="p-4">
            <div className="mb-3 aspect-[4/3] rounded-md bg-gradient-to-br from-brand/25 to-pink/20" />
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] font-semibold">{p.name}</h2>
              <span className="flex items-center gap-1 text-[11px] text-amber">
                <Star size={11} fill="currentColor" /> {p.rating}
              </span>
            </div>
            <p className="mt-0.5 text-[12px] text-muted">{p.price}</p>
            <Button size="sm" className="mt-3 w-full" onClick={() => setCart((c) => c + 1)}>
              <ShoppingCart size={13} /> Add to cart
            </Button>
          </Card>
        ))}
      </div>

      <Card className="mt-4 flex items-center justify-between p-4">
        <div className="text-[13px]">
          <span className="font-medium">Cart: </span>
          <span className="text-muted">{cart} item</span>
        </div>
        <Button variant="outline" size="sm" onClick={() => setCart(0)}>
          Clear cart
        </Button>
      </Card>

      <div className="mt-6 space-y-3">
        <h2 className="text-[15px] font-semibold">Konten panjang (uji scroll depth)</h2>
        {Array.from({ length: 6 }, (_, i) => (
          <p key={i} className="max-w-3xl text-[13px] leading-relaxed text-muted">
            Bagian {i + 1}. Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer
            posuere erat a ante venenatis dapibus posuere velit aliquet. Cras mattis consectetur
            purus sit amet fermentum. Donec ullamcorper nulla non metus auctor fringilla.
          </p>
        ))}
      </div>

      <Card className="mt-6 max-w-md p-4">
        <h2 className="text-[13px] font-semibold">Newsletter</h2>
        <div className="mt-2 flex gap-2">
          <input
            placeholder="email@example.com"
            className="w-full rounded-md border border-line bg-base px-3 py-1.5 text-[12px] placeholder:text-muted/50 focus:border-brand focus:outline-none"
          />
          <Button size="sm">Subscribe</Button>
        </div>
      </Card>
    </>
  )
}
