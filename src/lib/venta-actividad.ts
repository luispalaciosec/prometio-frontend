import type { Actividad, VentaAbierta } from "@/types/actividad"

/** «Ninguna en especial». */
export const NINGUNA = "ninguna"

/** Las ventas entre las que elegir. `null` = se están buscando; `undefined` = no se pregunta y decide el servidor. */
export type VentasParaElegir = Pick<VentaAbierta, "id" | "nombre">[] | null | undefined

/** La actividad de otra persona solo puede ir a una venta suya: no debe enterarse de las de sus compañeros. */
export function ventasPara(
  actividad: Pick<Actividad, "responsable_id">,
  ventas: VentaAbierta[] | null | undefined,
  perfilId: string | undefined,
): VentasParaElegir {
  return actividad.responsable_id === perfilId
    ? ventas
    : ventas && ventas.filter((venta) => venta.ejecutivo_id === actividad.responsable_id)
}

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
