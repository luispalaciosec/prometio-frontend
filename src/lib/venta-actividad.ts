import type { VentaAbierta } from "@/types/actividad"

/** «Ninguna en especial». */
export const NINGUNA = "ninguna"

/** Las ventas entre las que elegir. `null` = se están buscando; `undefined` = no se pregunta y decide el servidor. */
export type VentasParaElegir = Pick<VentaAbierta, "id" | "nombre">[] | null | undefined

export type VentaElegida = { oportunidad_id?: string; sin_oportunidad?: true }

/** Lo que se manda según lo elegido. `null` = falta elegir. */
export function ventaElegida(ventas: VentasParaElegir, valor: string | null): VentaElegida | null {
  if (!ventas?.length) {
    return {}
  }
  if (ventas.length === 1) {
    return { oportunidad_id: ventas[0].id }
  }
  if (valor === NINGUNA) {
    return { sin_oportunidad: true }
  }
  return valor && ventas.some((venta) => venta.id === valor) ? { oportunidad_id: valor } : null
}
