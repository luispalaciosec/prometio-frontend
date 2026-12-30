import { UserPlus } from "lucide-react"

import { fechaIngreso, ingresadoPor, type Ingreso } from "@/lib/lista-ingresos"

/** Quién ingresó la fila y cuándo, al pie de una tarjeta. */
export function IngresoLinea({
  ingreso,
  etiqueta = "Ingresado por",
}: {
  ingreso: Ingreso & { created_at: string }
  etiqueta?: string
}) {
  return (
    <p className="mt-2 flex items-center gap-1.5 text-kicker">
      <UserPlus className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
      <span className="sr-only">{etiqueta}</span>
      <span className="truncate">{ingresadoPor(ingreso)}</span>
      <span className="shrink-0">· {fechaIngreso(ingreso)}</span>
    </p>
  )
}
