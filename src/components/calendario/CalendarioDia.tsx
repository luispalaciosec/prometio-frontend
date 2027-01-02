import { Fragment, useEffect, useState } from "react"

import { AgendarAqui } from "@/components/calendario/AgendarAqui"
import { CalendarioEventoFila, type AccionesEvento } from "@/components/calendario/CalendarioEventoFila"
import { claveEvento, type CeldaCalendario } from "@/lib/calendario-rango"
import { horaEmpresa } from "@/lib/regional"

export function CalendarioDia({
  celda,
  pasado,
  onAgendar,
  ...acciones
}: { celda: CeldaCalendario; pasado: boolean; onAgendar: (dia: string) => void } & AccionesEvento) {
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), 60_000)
    return () => clearInterval(reloj)
  }, [])

  const { eventos } = celda
  const conHora = eventos.some(({ fecha }) => fecha.length > 10)
  const sigue = eventos.findIndex(({ fecha }) => fecha.length > 10 && Date.parse(fecha) >= ahora)
  const marca = celda.hoy && conHora ? (sigue === -1 ? eventos.length : sigue) : null
  const linea = (
    <li className="flex items-center gap-2 text-kicker font-medium text-primary tabular-nums after:h-px after:flex-1 after:bg-primary/40">
      <span>{`Ahora, ${horaEmpresa(new Date(ahora).toISOString())}`}</span>
    </li>
  )
  return (
    <div className="space-y-2">
      {eventos.length > 0 ? (
        <ul role="list" className="space-y-2">
          {eventos.map((evento, i) => (
            <Fragment key={claveEvento(evento)}>
              {marca === i ? linea : null}
              <li>
                <CalendarioEventoFila evento={evento} {...acciones} />
              </li>
            </Fragment>
          ))}
          {marca === eventos.length ? linea : null}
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
