import { CalendarioEventoChip } from "@/components/calendario/CalendarioEventoFila"
import { diaDicho } from "@/lib/actividades-pendientes"
import { claveEvento, type CeldaCalendario } from "@/lib/calendario-rango"
import { cn } from "@/lib/utils"

const MAX_VISIBLE = 3
const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]

/** Tocar un día agenda ahí; uno que ya pasó solo se mira. En el teléfono cada día dice cuántas cosas tiene. */
export function CalendarioMes({
  celdas,
  hoy,
  onAgendar,
  onVerDia,
}: {
  celdas: CeldaCalendario[]
  hoy: string
  onAgendar: (dia: string) => void
  onVerDia: (dia: string) => void
}) {
  return (
    <div>
      <div className="mb-1 grid grid-cols-7 gap-px" aria-hidden>
        {DIAS.map((dia) => (
          <p key={dia} className="px-1 text-micro max-md:text-center">
            {dia}
          </p>
        ))}
      </div>
      <ul role="list" className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-border bg-border">
        {celdas.map(({ iso, dia, hoy: esHoy, inMonth, eventos }) => {
          const pasado = iso < hoy
          const extra = eventos.length - MAX_VISIBLE
          return (
            <li key={iso} className={cn("relative min-h-14 min-w-0 md:min-h-32 md:p-1", inMonth ? "bg-background" : "bg-muted")}>
              <button
                type="button"
                aria-label={`${pasado ? "Ver" : "Agendar"} ${diaDicho(iso)}${eventos.length ? `, ${pasado ? "tuvo" : "ya tiene"} ${eventos.length}` : ""}`}
                aria-current={esHoy ? "date" : undefined}
                className="absolute inset-0 cursor-pointer outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-inset"
                onClick={() => (pasado ? onVerDia(iso) : onAgendar(iso))}
              />
              <div className="pointer-events-none relative flex flex-col gap-0.5 max-md:items-center max-md:pt-1.5">
                <span
                  aria-hidden
                  className={cn(
                    "inline-flex size-6 items-center justify-center rounded-full text-kicker tabular-nums",
                    inMonth && "text-foreground",
                    esHoy && "bg-primary font-medium text-primary-foreground",
                  )}
                >
                  {dia}
                </span>
                {eventos.length > 0 ? (
                  <span aria-hidden className="rounded-full bg-primary/15 px-1.5 text-xs font-medium text-primary tabular-nums md:hidden">
                    {eventos.length}
                  </span>
                ) : null}
                <div className="hidden space-y-0.5 md:block [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
                  {eventos.slice(0, MAX_VISIBLE).map((evento) => (
                    <CalendarioEventoChip key={claveEvento(evento)} evento={evento} corto />
                  ))}
                  {extra > 0 ? (
                    <button
                      type="button"
                      aria-label={`Ver ${extra} más, ${diaDicho(iso)}`}
                      className="min-h-6 rounded px-1 text-xs text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/60"
                      onClick={() => onVerDia(iso)}
                    >
                      Ver {extra} más
                    </button>
                  ) : null}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
