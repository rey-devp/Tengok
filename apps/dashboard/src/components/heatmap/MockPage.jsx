/**
 * Fake page snapshot used as the heatmap backdrop while the real
 * screenshot pipeline is not wired yet (see PRD F3).
 */
export default function MockPage() {
  return (
    <div className="flex h-full w-full flex-col bg-[#efece6] text-[#2a2530]">
      {/* browser chrome */}
      <div className="flex items-center gap-1.5 border-b border-black/10 bg-[#e2ded6] px-3 py-2">
        <span className="size-2 rounded-full bg-[#e5736f]" />
        <span className="size-2 rounded-full bg-[#e5b96f]" />
        <span className="size-2 rounded-full bg-[#8fce8f]" />
        <div className="ml-3 flex-1 rounded-sm bg-white/70 px-2 py-0.5 text-[8px] text-black/40">
          tengok-demo.store/products
        </div>
      </div>

      {/* site header */}
      <div className="flex items-center justify-between border-b border-black/10 px-5 py-3">
        <div className="flex items-center gap-2">
          <div className="size-4 rounded bg-[#7553ff]" />
          <span className="text-[10px] font-bold">Tengok Store</span>
        </div>
        <div className="flex items-center gap-3 text-[8px] font-medium text-black/60">
          <span>Products</span>
          <span>Pricing</span>
          <span>Docs</span>
          <span className="rounded bg-[#7553ff] px-2 py-1 text-white">Sign up</span>
        </div>
      </div>

      {/* hero */}
      <div className="px-5 py-5">
        <p className="text-[7px] font-semibold uppercase tracking-widest text-[#7553ff]">
          New collection
        </p>
        <h2 className="mt-1 text-[15px] font-extrabold leading-tight">
          Behavior insights for every page
        </h2>
        <p className="mt-1 max-w-[60%] text-[8px] leading-relaxed text-black/50">
          See where people click, how far they scroll and which sections they ignore.
        </p>
        <div className="mt-3 flex gap-2">
          <span className="rounded bg-[#7553ff] px-3 py-1 text-[8px] font-semibold text-white">
            Start free
          </span>
          <span className="rounded border border-black/20 px-3 py-1 text-[8px] font-semibold">
            Live demo
          </span>
        </div>
      </div>

      {/* product grid */}
      <div className="grid flex-1 grid-cols-3 gap-3 px-5 pb-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded border border-black/10 bg-white p-2">
            <div className="mb-2 aspect-[4/3] rounded-sm bg-[#e6e1f7]" />
            <div className="h-1.5 w-3/4 rounded bg-black/15" />
            <div className="mt-1 h-1.5 w-1/2 rounded bg-black/10" />
            <div className="mt-2 h-4 w-1/2 rounded bg-[#7553ff]/80" />
          </div>
        ))}
      </div>

      {/* footer strip */}
      <div className="border-t border-black/10 bg-[#e7e3db] px-5 py-2 text-[7px] text-black/40">
        © 2026 Tengok Store · Privacy · Terms
      </div>
    </div>
  )
}
