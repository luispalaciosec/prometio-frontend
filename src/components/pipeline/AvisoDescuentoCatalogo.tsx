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
  // Que el redondeo no muestre un porcentaje igual al umbral cuando en realidad lo pasa.
  let mostrado: number | null = null
  for (let decimales = 2; descuento != null && decimales <= 6; decimales++) {
    mostrado = Math.round(descuento * 10 ** decimales) / 10 ** decimales
    if (mostrado > config!.umbral_descuento_aprobacion_pct) {
      break
    }
  }
  return (
    // Vacía sale del flujo sin `display: none`, para que el lector de pantalla ya la conozca al llenarse.
    <div role="status" className="empty:sr-only">
      {mostrado != null ? (
        <p className="flex items-start gap-1.5 text-ui">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" strokeWidth={1.75} aria-hidden />
          <span>{formatNumero(mostrado)}% bajo el catálogo: pedirá aprobación</span>
        </p>
      ) : null}
    </div>
  )
}
