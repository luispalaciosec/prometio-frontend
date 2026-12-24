import type { ReactNode } from "react"

import { RadioGroupItem } from "@/components/ui/radio-group"

/** Opción de un RadioGroup con toda la tarjeta como zona de clic. */
export function OpcionMarca({
  id,
  value,
  titulo,
  detalle,
  children,
}: {
  id: string
  value: string
  titulo: string
  detalle: string
  children?: ReactNode
}) {
  return (
    <label className="flex min-w-0 cursor-pointer flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-raised transition-colors hover:border-primary/30 has-data-checked:border-primary has-data-checked:bg-primary/5 has-data-disabled:cursor-not-allowed has-data-disabled:opacity-60 motion-reduce:transition-none">
      <span className="flex items-start gap-2">
        <RadioGroupItem
          value={value}
          id={id}
          aria-labelledby={`${id}-titulo`}
          aria-describedby={`${id}-detalle`}
          className="mt-0.5 border-muted-foreground"
        />
        <span className="min-w-0">
          <span id={`${id}-titulo`} className="block text-ui-medium">
            {titulo}
          </span>
          <span id={`${id}-detalle`} className="mt-1 block text-kicker">
            {detalle}
          </span>
        </span>
      </span>
      {children}
    </label>
  )
}
