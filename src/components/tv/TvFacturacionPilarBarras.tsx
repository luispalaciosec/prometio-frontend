import { formatMoney } from "@/lib/regional"
import { cn } from "@/lib/utils"
import type { FacturacionPilar } from "@/types/tv-financiero"

const TONOS = ["bg-primary", "bg-success", "bg-highlight", "bg-warning", "bg-primary/50"]

export function TvFacturacionPilarBarras({ pilares }: { pilares: FacturacionPilar[] }) {
  // El tono sale del lugar del pilar en la lista completa: no cambia aunque otro quede en cero.
  const filas = pilares
    .map((pilar, i) => ({
      ...pilar,
      tono: pilar.clave === "sin_clasificar" ? "bg-muted-foreground/60" : TONOS[i % TONOS.length],
    }))
    .filter((row) => row.valor > 0)

  if (filas.length === 0) {
    return <p className="text-kicker text-muted-foreground">Sin facturación este mes.</p>
  }

  const max = Math.max(...filas.map((row) => row.valor), 1)

  return (
    <ul className="space-y-2.5">
      {filas.map((row) => {
        const pct = Math.round((row.valor / max) * 100)
        return (
          <li key={row.clave}>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <span className="truncate text-ui">{row.nombre}</span>
              <span className="shrink-0 text-kicker tabular-nums text-muted-foreground">
                {formatMoney(row.valor)}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div className={cn("h-full rounded-full transition-[width]", row.tono)} style={{ width: `${pct}%` }} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}
