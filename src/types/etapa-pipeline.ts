/** Cada empresa define sus etapas; solo `cierre_ganado` y `cierre_perdido` son fijas. */
export type EtapaPipelineCodigo = string

export type EtapaTono = "temprana" | "media" | "ganado" | "perdido"

export type EtapaPipeline = {
  id: string
  organizacion_id: string
  codigo: EtapaPipelineCodigo
  nombre: string
  orden: number
  probabilidad_cierre_default_pct: number
  umbral_alerta_horas: number | null
  /** null hasta que el servidor tenga las reglas por etapa. */
  exige_proxima_actividad?: boolean | null
  max_dias_en_etapa?: number | null
  /* De aquí abajo, ausentes en un backend anterior a las etapas propias. */
  /** false: archivada; solo llega con `?incluir_archivadas=true`. */
  activa?: boolean
  reemplazada_por?: string | null
  /** null en las archivadas. */
  tono?: EtapaTono | null
  se_entra_cuando?: string | null
  se_avanza_cuando?: string | null
  se_pierde_cuando?: string | null
  quien_responde?: string | null
}
