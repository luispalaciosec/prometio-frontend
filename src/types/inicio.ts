import type { Actividad } from "./actividad"
import type { Alerta } from "./alerta"
import type { CotizacionConLineas } from "./cotizacion"
import type { MetasComerciales } from "./dashboard"

export type ActividadesVencidas = {
  /** Cuántas son en total: `filas` trae solo las más recientes. */
  total: number
  filas: Actividad[]
}

export type Inicio = {
  generado_en: string
  dias_ventana: number
  actividades_proximas: Actividad[]
  /** Solo las propias. Falta si el servidor es anterior. */
  actividades_vencidas?: ActividadesVencidas
  cotizaciones_por_vencer: CotizacionConLineas[]
  alertas: Alerta[]
  metas: MetasComerciales
}
