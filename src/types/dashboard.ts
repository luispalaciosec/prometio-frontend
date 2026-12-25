import type { EtapaTono } from "./etapa-pipeline"

export type PipelinePorEtapa = {
  etapa: string
  nombre: string
  orden: number
  cantidad: number
  valor_en_juego: number
  /** Ausente en un backend anterior: se calcula por código. */
  tono?: EtapaTono
}

export type ConversionResumen = {
  ganadas: number
  perdidas: number
  tasa_conversion_pct: number | null
}

export type CotizacionesPorEstado = {
  estado: string
  cantidad: number
}

export type ActividadPorVendedor = {
  responsable_id: string
  nombre_completo: string
  cantidad: number
}

export type CausaPerdidaResumen = {
  causa_perdida_id: string
  nombre: string
  cantidad: number
}

export type MetaVendedor = {
  perfil_id: string
  nombre_completo: string
  monto_meta: number
  valor_cerrado: number
  avance_pct: number
}

export type MetasComerciales = {
  periodo_tipo: string | null
  fecha_inicio: string | null
  fecha_fin: string | null
  meta_total: number | null
  /** null si la meta de agencia mide facturación y Contífico no respondió (ver `cerrado_no_disponible`). */
  valor_cerrado_total: number | null
  avance_total_pct: number | null
  por_vendedor: MetaVendedor[]
  /** Contífico no respondió: el cerrado de la meta de agencia no se pudo calcular. */
  cerrado_no_disponible?: boolean
  /** Contífico devolvió más documentos que el tope de lectura: el cerrado puede estar incompleto. */
  cerrado_truncado?: boolean
  /** Con qué se mide la meta de la empresa. Ausente = facturación (el servidor aún no lo informa). */
  medido_con?: "facturacion" | "ventas_ganadas"
  /** `false` cuando no hay facturación que consultar (Contífico apagado). Ausente = disponible. */
  facturacion_disponible?: boolean
}

/** Cotizaciones en `por_facturar`: subtotal sin IVA. Estado actual, no depende del rango. */
export type PendientePorFacturar = {
  monto: number
  cantidad: number
}

export type DashboardKPIs = {
  pipeline_por_etapa: PipelinePorEtapa[]
  valor_total_en_juego: number
  conversion: ConversionResumen
  cotizaciones_por_estado: CotizacionesPorEstado[]
  actividades_por_vendedor: ActividadPorVendedor[]
  causas_perdida: CausaPerdidaResumen[]
  metas: MetasComerciales
  pendiente_por_facturar: PendientePorFacturar
}
