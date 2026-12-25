import type { ReactNode } from "react"

import { MensajeError } from "@/components/marca/MensajeError"
import { Label } from "@/components/ui/label"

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
