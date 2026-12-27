import type { ReactNode } from "react"

import { Checkbox } from "@/components/ui/checkbox"
import { RadioGroupItem } from "@/components/ui/radio-group"

/** Opción con toda la tarjeta como zona de clic: de un RadioGroup o, con `casilla`, una casilla suelta. */
export function OpcionMarca({
  id,
  value,
  titulo,
  detalle,
  describe,
  casilla,
  children,
}: {
  id: string
  value: string
  titulo: string
  detalle?: string
  /** `id` de algo dentro de `children` que también describe la opción. */
  describe?: string
  casilla?: { marcada: boolean; alCambiar: (marcada: boolean) => void }
  children?: ReactNode
}) {
  const comunes = {
    id,
    "aria-labelledby": `${id}-titulo`,
    "aria-describedby": [detalle && `${id}-detalle`, describe].filter(Boolean).join(" ") || undefined,
    className: "mt-0.5 border-muted-foreground",
  }
  return (
    <label className="flex min-w-0 cursor-pointer flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-raised transition-colors hover:border-primary/30 has-data-checked:border-primary has-data-checked:bg-primary/5 has-data-disabled:cursor-not-allowed has-data-disabled:opacity-60 motion-reduce:transition-none">
      <span className="flex items-start gap-2">
        {casilla ? (
          <Checkbox {...comunes} checked={casilla.marcada} onCheckedChange={(v) => casilla.alCambiar(v === true)} />
        ) : (
          <RadioGroupItem {...comunes} value={value} />
        )}
        <span className="min-w-0">
          <span id={`${id}-titulo`} className="block text-ui-medium">
            {titulo}
          </span>
          {detalle ? (
            <span id={`${id}-detalle`} className="mt-1 block text-kicker">
              {detalle}
            </span>
          ) : null}
        </span>
      </span>
      {children}
    </label>
  )
}
