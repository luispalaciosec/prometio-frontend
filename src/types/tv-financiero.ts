import type { Pilar } from "@/types/servicio"

export type FacturacionPorPilar = Record<Pilar | "sin_clasificar", number>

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
  /** `false` cuando Contífico está apagado: no hay facturación que mostrar. Ausente = disponible. */
  facturacion_disponible?: boolean
}

export const PILAR_FINANCIERO_ORDEN: (Pilar | "sin_clasificar")[] = [
  "marca",
  "crecimiento",
  "transformacion",
  "transversal",
  "sin_clasificar",
]

export const PILAR_FINANCIERO_LABELS: Record<Pilar | "sin_clasificar", string> = {
  marca: "Marca",
  crecimiento: "Crecimiento",
  transformacion: "Transformación",
  transversal: "Transversal",
  sin_clasificar: "Sin clasificar",
}
