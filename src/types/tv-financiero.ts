import { PILARES_DE_HOY } from "@/lib/api/pilar"

type ClaveDeAntes = "marca" | "crecimiento" | "transformacion" | "transversal" | "sin_clasificar"

export type FacturacionPorPilar = Record<ClaveDeAntes, number>

export type FacturacionPilar = { clave: string; nombre: string; valor: number }

export type TvFinanciero = {
  /** `null` cuando la empresa no usa Contífico. */
  cuenta_verificada: boolean | null
  /** Lo facturado puede estar incompleto (tope de lectura de Contífico). */
  facturacion_truncada?: boolean
  /** `null` cuando la empresa no usa Contífico. */
  facturado_mes_actual: number | null
  pendiente_por_facturar_aproximado: number
  cotizaciones_pendientes_aproximado: number
  /** `null` cuando la empresa no usa pilares. */
  facturacion_por_pilar: FacturacionPorPilar | null
  /** Con los nombres y el orden de la empresa, «Sin clasificar» al final. Ausente = backend anterior. */
  facturacion_pilares?: FacturacionPilar[] | null
  /** `false` cuando Contífico está apagado: no hay facturación que mostrar. Ausente = disponible. */
  facturacion_disponible?: boolean
}

/** Las filas a mostrar, o `null` si la empresa no usa pilares. Sin `facturacion_pilares` usa la respuesta anterior. */
export function filasPorPilar(datos: TvFinanciero): FacturacionPilar[] | null {
  if (datos.facturacion_pilares !== undefined) {
    return datos.facturacion_pilares
  }
  const antes = datos.facturacion_por_pilar
  if (!antes) {
    return null
  }
  return [...PILARES_DE_HOY, { clave: "sin_clasificar", nombre: "Sin clasificar" }].map(({ clave, nombre }) => ({
    clave,
    nombre,
    valor: antes[clave as ClaveDeAntes] ?? 0,
  }))
}
