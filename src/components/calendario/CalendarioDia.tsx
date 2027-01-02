import { AgendarAqui } from "@/components/calendario/AgendarAqui"
import { CalendarioEventoFila, type AccionesEvento } from "@/components/calendario/CalendarioEventoFila"
import { claveEvento, type CeldaCalendario } from "@/lib/calendario-rango"

export function CalendarioDia({
  celda,
  pasado,
  onAgendar,
  ...acciones
}: { celda: CeldaCalendario; pasado: boolean; onAgendar: (dia: string) => void } & AccionesEvento) {
  return (
    <div className="space-y-2">
      {celda.eventos.length > 0 ? (
        <ul role="list" className="space-y-2">
          {celda.eventos.map((evento) => (
            <li key={claveEvento(evento)}>
              <CalendarioEventoFila evento={evento} {...acciones} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-4 text-center text-ui text-muted-foreground">
          {pasado ? "No hubo nada este día." : "Nada para este día. Agenda una llamada o una visita."}
        </p>
      )}
      {pasado ? null : <AgendarAqui dia={celda.iso} onAgendar={onAgendar} />}
    </div>
  )
}
