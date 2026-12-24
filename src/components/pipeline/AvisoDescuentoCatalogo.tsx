import { TriangleAlert } from "lucide-react"

import { descuentoQuePideAprobacion } from "@/lib/calculo-cotizacion"
import { formatNumero } from "@/lib/regional"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

/** Ayuda junto al precio: el descuento sobre el catálogo pasa del umbral. Al enviar decide el servidor. */
export function AvisoDescuentoCatalogo({
  precio,
  precioCatalogo,
  config,
}: {
  precio: number | null
  precioCatalogo: number | null
  config: ConfiguracionGeneral | null
}) {
  const descuento = descuentoQuePideAprobacion(precio, precioCatalogo, config)
  return (
    <div role="status" className="empty:hidden">
      {descuento != null ? (
        <p className="flex items-start gap-1.5 text-ui">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" strokeWidth={1.75} aria-hidden />
          <span>{formatNumero(Math.round(descuento * 100) / 100)}% bajo el catálogo: pedirá aprobación</span>
        </p>
      ) : null}
    </div>
  )
}
