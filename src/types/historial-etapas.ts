/** Cómo se registró la entrada a la etapa. `carga_inicial`: la fecha es la de la carga de datos, no la de entrada real. */
export type OrigenCambioEtapa = "creacion" | "cambio" | "carga_inicial"

/** Una fila de `GET /oportunidades/{id}/historial-etapas`, ordenadas por `created_at`. */
export type CambioEtapa = {
  /** Códigos de etapa (`EtapaPipelineCodigo`); se nombran con `GET /config/etapas-pipeline`. */
  etapa_anterior: string | null
  etapa_nueva: string
  ejecutivo_id: string | null
  origen: OrigenCambioEtapa
  created_at: string
  /** Días en esa etapa (2 decimales). En la actual, hasta ahora. */
  dias_en_etapa: number
  es_actual: boolean
}
