import { useState } from "react"

import { MensajeError } from "@/components/marca/MensajeError"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { DiaHora } from "@/lib/actividad-formulario"
import { toDatetimeLocalValue } from "@/lib/datetime-local"
import { horaEmpresa } from "@/lib/regional"
import { leerRegional } from "@/lib/regional-store"

const CAMPO = "h-11 sm:h-10"

/** Día y hora de la empresa. El error va debajo de los dos. */
export function CamposDiaHora({
  id,
  valor,
  onValor,
  error,
  readOnly,
}: {
  id: string
  valor: DiaHora
  onValor: (valor: DiaHora) => void
  error: string | null
  readOnly: boolean
}) {
  // Quien trabaja desde otra zona tiene que saber cuál hora está escribiendo.
  const [otraHora] = useState(() => {
    const ahora = new Date().toISOString()
    return horaEmpresa(ahora) !== toDatetimeLocalValue(ahora).slice(11)
  })
  const comunes = {
    className: CAMPO,
    readOnly,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
  }
  return (
    <div className="grid gap-1.5">
      <div className="grid grid-cols-2 items-end gap-3">
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor={`${id}-dia`}>Día</Label>
          <Input
            {...comunes}
            id={`${id}-dia`}
            type="date"
            required
            value={valor.dia}
            onChange={(event) => onValor({ ...valor, dia: event.target.value })}
          />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor={`${id}-hora`}>{otraHora ? `Hora de ${leerRegional().pais_nombre}` : "Hora"}</Label>
          <Input
            {...comunes}
            id={`${id}-hora`}
            type="time"
            required
            value={valor.hora}
            onChange={(event) => onValor({ ...valor, hora: event.target.value })}
          />
        </div>
      </div>
      {error ? <MensajeError id={`${id}-error`}>{error}</MensajeError> : null}
    </div>
  )
}
