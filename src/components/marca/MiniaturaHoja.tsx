import type { ModoHoja } from "@/types/organizacion"

/** Dibujo de una página con cada tipo de hoja. Con «La mía» y una hoja subida, es la hoja de verdad. */
export function MiniaturaHoja({ modo, imagen }: { modo: ModoHoja; imagen?: string | null }) {
  const propia = modo === "propia"
  return (
    <span
      aria-hidden
      className="relative mx-auto flex aspect-[210/297] w-24 flex-col overflow-hidden rounded-sm border border-border bg-white shadow-raised"
    >
      {propia && imagen ? <img src={imagen} alt="" className="absolute inset-0 size-full object-cover" /> : null}
      {modo === "ninguna" ? <span className="h-5 shrink-0 bg-[var(--brand-sidebar)]" /> : null}
      {modo === "automatica" ? (
        <span className="mx-2 mt-2 flex items-center gap-1 border-b border-[var(--brand-primary)] pb-1.5">
          <span className="size-2.5 rounded-full bg-[var(--brand-primary)]" />
          <span className="h-1 w-8 rounded-full bg-[var(--brand-sidebar)]" />
        </span>
      ) : null}
      {propia && !imagen ? (
        <span className="mx-2 mt-2 h-5 shrink-0 rounded-xs border border-dashed border-[var(--brand-primary)]" />
      ) : null}
      {propia && imagen ? null : (
        <span className="flex flex-1 flex-col gap-1.5 px-2 pt-3">
          {["w-10", "w-full", "w-full", "w-14"].map((ancho, i) => (
            <span key={i} className={`h-1 rounded-full bg-[var(--brand-sidebar)]/15 ${ancho}`} />
          ))}
        </span>
      )}
      {modo === "automatica" ? <span className="h-2.5 shrink-0 bg-[var(--brand-primary)]" /> : null}
      {propia && !imagen ? (
        <span className="mx-2 mb-2 h-3 shrink-0 rounded-xs border border-dashed border-[var(--brand-primary)]" />
      ) : null}
    </span>
  )
}
