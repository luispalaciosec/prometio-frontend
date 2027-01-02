import { AgendarAqui } from "@/components/calendario/AgendarAqui"
import { CalendarioEventoChip } from "@/components/calendario/CalendarioEventoFila"
import { claveEvento, type CeldaCalendario } from "@/lib/calendario-rango"
import { cn } from "@/lib/utils"

const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]

/** Un día debajo de otro hasta que las siete columnas dejan leer los nombres. */
export function CalendarioSemana({
  celdas,
  hoy,
  onAgendar,
}: {
  celdas: CeldaCalendario[]
  hoy: string
  onAgendar: (dia: string) => void
}) {
  return (
    <div className="grid gap-2 xl:grid-cols-7">
      {celdas.map((celda, i) => (
        <section
          key={celda.iso}
          aria-labelledby={`dia-${celda.iso}`}
          className={cn(
            "flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-2 xl:min-h-64 xl:p-1.5",
            celda.hoy ? "border-2 border-primary" : "border-border",
          )}
        >
          <h3 id={`dia-${celda.iso}`} className="px-1 text-ui-medium">
            {DIAS[i]} {celda.dia}
            {celda.hoy ? <span className="text-primary"> · Hoy</span> : null}
          </h3>
          {celda.eventos.length > 0 ? (
            <ul role="list" className="space-y-1.5">
              {celda.eventos.map((evento) => (
                <li key={claveEvento(evento)}>
                  <CalendarioEventoChip evento={evento} />
                </li>
              ))}
            </ul>
          ) : celda.iso < hoy ? (
            <p className="px-1 text-kicker">Sin nada</p>
          ) : null}
          {celda.iso < hoy ? null : (
            <AgendarAqui dia={celda.iso} onAgendar={onAgendar} className="mt-auto xl:h-auto xl:min-h-9 xl:px-1 xl:py-1.5 xl:text-xs xl:whitespace-normal" />
          )}
        </section>
      ))}
    </div>
  )
}
