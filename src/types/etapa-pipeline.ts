import type { TipoActividad } from "@/types/actividad"
import type { NivelRequisito } from "@/types/requisitos"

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
  /* Metas (migración 0115). Ausentes en un backend anterior: la pantalla no las ofrece. */
  /** De las que entran, cuántas deberían pasar a la siguiente. Solo en abiertas. */
  conversion_esperada_pct?: number | null
  /** Entradas por semana; en Ganado, ventas. Perdido no lleva. */
  meta_semanal?: number | null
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
  /* Reglas y automatismos (migración 0114). Ausentes en un backend anterior: la pantalla no los ofrece. */
  nivel_proxima_actividad?: NivelRequisito
  nivel_datos?: NivelRequisito
  /** Se piden al salir de la etapa hacia adelante: claves fijas o `campo:<clave>`. */
  datos_obligatorios?: string[]
  tarea_activa?: boolean
  tarea_tipo?: TipoActividad | null
  tarea_texto?: string | null
  tarea_plazo_horas?: number | null
  /** A quién pasa la venta al entrar. */
  pasar_a_perfil_id?: string | null
}

/** Un juego de etapas para empezar. */
export type MetodoVenta = {
  clave: "recomendado" | "clasico"
  nombre: string
  descripcion: string
  /** Los nombres de las abiertas, en orden. */
  etapas: string[]
  /** Los avisos cuentan solo el horario de atención. */
  horas_habiles: boolean
  /** La empresa tiene estas mismas etapas en este orden; cambiarles el nombre no cuenta. */
  actual: boolean
}
