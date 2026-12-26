// Los reportes de medición: `GET /embudo/semana` y `GET /embudo/conversion`. Días `AAAA-MM-DD` de la empresa.

import type { EtapaTono } from "@/types/etapa-pipeline"

export type CausaCantidad = { nombre: string; cantidad: number }

export type EtapaSemana = {
  codigo: string
  nombre: string
  tono: EtapaTono
  entradas: number
  entradas_anterior: number
  meta_semanal: number | null
}

export type AlertasVendedor = {
  /** Null: «Sin responsable». */
  perfil_id: string | null
  nombre: string
  /** Todas, también las escaladas. */
  alertas: number
  escaladas: number
}

export type EmbudoSemana = {
  desde: string
  hasta: string
  en_curso: boolean
  /** Día del primer movimiento registrado; null: aún no hay ninguno. Falta si el servidor todavía no lo manda. */
  historial_desde?: string | null
  etapas: EtapaSemana[]
  ganadas: {
    cantidad: number
    valor: number
    cantidad_anterior: number
    valor_anterior: number
    meta_semanal: number | null
  }
  perdidas: { cantidad: number; cantidad_anterior: number; causas: CausaCantidad[] }
  /** Null en la semana en curso: no se pudo calcular. En las demás, no aplica. */
  alertas_por_vendedor: AlertasVendedor[] | null
  /** Null: la empresa no vende servicios recurrentes. `mes` es el primer día del mes. */
  ingreso_recurrente: { mes: string; valor: number; contratos: number } | null
}

export type EtapaConversion = {
  codigo: string
  nombre: string
  tono: EtapaTono
  llegaron: number
  /** Las que cuentan para la conversión: avanzaron + abiertas + perdidas. */
  base: number
  avanzaron: number
  abiertas: number
  perdidas: number
  /** Null: sin datos, no es un 0 %. */
  conversion_pct: number | null
  conversion_esperada_pct: number | null
  /** Instante desde el que cuenta `base`; null = desde siempre. */
  desde: string | null
  dias_mediana: number | null
  dias_promedio: number | null
  estancias: number
}

export type PerdidasDesde = {
  /** Null: «Sin etapa conocida», siempre al final. */
  codigo: string | null
  nombre: string
  cantidad: number
  causas: CausaCantidad[]
}

export type EmbudoConversion = {
  desde: string
  hasta: string
  historial_desde: string | null
  etapas: EtapaConversion[]
  perdidas_desde: PerdidasDesde[]
  nacidas_ganadas: { cantidad: number; valor: number }
  sin_historial_completo: number
  total: number
  mas_debil: { codigo: string; motivo: "bajo_lo_esperado" | "menor_conversion" } | null
  estado_debil: "senalada" | "segun_lo_esperado" | "pocos_datos"
}
