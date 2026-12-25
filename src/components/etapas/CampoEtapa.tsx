import type { ReactNode } from "react"

import { MensajeError } from "@/components/marca/MensajeError"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"

/** Etiqueta, control, ayuda y error, enlazados. El control recibe los atributos que lo describen. */
export function CampoConError({
  id,
  etiqueta,
  ayuda,
  error,
  children,
}: {
  id: string
  etiqueta: string
  ayuda?: string
  error?: string
  children: (atributos: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode
}) {
  const descrito = [error && `${id}-error`, ayuda && `${id}-ayuda`].filter(Boolean).join(" ")
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label htmlFor={id}>{etiqueta}</Label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": descrito || undefined,
      })}
      {error ? <MensajeError id={`${id}-error`}>{error}</MensajeError> : null}
      {ayuda ? (
        <p id={`${id}-ayuda`} className="text-kicker">
          {ayuda}
        </p>
      ) : null}
    </div>
  )
}

export function CasillaConAyuda({
  id,
  etiqueta,
  ayuda,
  marcada,
  onCambiar,
}: {
  id: string
  etiqueta: string
  ayuda: string
  marcada: boolean
  onCambiar: (marcada: boolean) => void
}) {
  return (
    <div className="flex items-start gap-2.5">
      <Checkbox
        id={id}
        className="mt-0.5"
        aria-describedby={`${id}-ayuda`}
        checked={marcada}
        onCheckedChange={(v) => onCambiar(v === true)}
      />
      <div className="min-w-0 space-y-1">
        <label htmlFor={id} className="text-ui">
          {etiqueta}
        </label>
        <p id={`${id}-ayuda`} className="text-kicker">
          {ayuda}
        </p>
      </div>
    </div>
  )
}

/** Opciones excluyentes, todas a la vista: cada una dice qué pasa en la práctica. */
export function OpcionesConAyuda<T extends string>({
  id,
  etiqueta,
  opciones,
  valor,
  nota,
  onCambiar,
}: {
  id: string
  etiqueta: string
  /** Lo que cambia según lo elegido. */
  nota?: string | false
  opciones: { valor: T; titulo: string; detalle: string }[]
  valor: T
  onCambiar: (valor: T) => void
}) {
  return (
    <div className="min-w-0">
      <p id={`${id}-etiqueta`} className="mb-2 text-kicker">
        {etiqueta}
      </p>
      <RadioGroup aria-labelledby={`${id}-etiqueta`} value={valor} onValueChange={(v) => onCambiar(v as T)}>
        {opciones.map((opcion) => (
          <div key={opcion.valor} className="flex items-start gap-2.5">
            <RadioGroupItem
              id={`${id}-${opcion.valor}`}
              value={opcion.valor}
              className="mt-0.5 border-muted-foreground"
              aria-describedby={`${id}-${opcion.valor}-ayuda`}
            />
            <div className="min-w-0">
              <label htmlFor={`${id}-${opcion.valor}`} className="text-ui">
                {opcion.titulo}
              </label>
              <p id={`${id}-${opcion.valor}-ayuda`} className="text-kicker">
                {opcion.detalle}
              </p>
            </div>
          </div>
        ))}
      </RadioGroup>
      <p role="status" className={nota ? "mt-2 text-ui" : undefined}>
        {nota || null}
      </p>
    </div>
  )
}
