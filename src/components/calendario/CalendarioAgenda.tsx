import { Calendar } from "lucide-react"

import { CalendarioEventoFila, type AccionesEvento } from "@/components/calendario/CalendarioEventoFila"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { claveEvento, type CeldaCalendario } from "@/lib/calendario-rango"
import { diaCompleto } from "@/lib/mi-dia"

export function CalendarioAgenda({
  celdas,
  onNueva,
  ...acciones
}: { celdas: CeldaCalendario[]; onNueva: () => void } & AccionesEvento) {
  const conEventos = celdas.filter((celda) => celda.eventos.length > 0)
  if (conEventos.length === 0) {
    return (
      <EmptyState
        icon={Calendar}
        title="Nada en este mes"
        body="Aquí salen tus llamadas y visitas, los cumpleaños y las cotizaciones que vencen."
        action={
          <Button type="button" variant="outline" size="sm" className="h-11 sm:h-8" onClick={onNueva}>
            Agendar algo
          </Button>
        }
      />
    )
  }
  return (
    <div className="space-y-6">
      {conEventos.map((celda) => (
        <section key={celda.iso} aria-labelledby={`dia-${celda.iso}`} className="space-y-2">
          <h3 id={`dia-${celda.iso}`} className="text-section">
            {diaCompleto(celda.iso)}
            {celda.hoy ? <span className="text-primary"> · Hoy</span> : null}
          </h3>
          <ul role="list" className="space-y-2">
            {celda.eventos.map((evento) => (
              <li key={claveEvento(evento)}>
                <CalendarioEventoFila evento={evento} {...acciones} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
