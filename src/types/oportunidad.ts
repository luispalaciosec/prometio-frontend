import type { EtapaPipelineCodigo } from "./etapa-pipeline"
import type { PropiedadesCustom } from "./requisitos"

export type LeadScoreDesglose = {
  frescura: number
  seguimiento: number
  primera_respuesta: number | null
  /** `null` = no aplica: la empresa no definió los montos. */
  tamano_deal: number | null
  /** `null` = no aplica: se le vende a una persona. */
  fit_empresa: number | null
}

export type Oportunidad = {
  id: string
  organizacion_id: string
  /** Etiqueta libre para distinguir deals del mismo contacto/empresa. */
  nombre: string | null
  contacto_id: string
  /** Lo calcula el servidor, también si el contacto está inactivo. */
  contacto_nombre?: string | null
  /** `null` = se le vende a la persona, sin empresa. */
  empresa_id: string | null
  ejecutivo_id: string
  etapa: EtapaPipelineCodigo
  valor_referencial: number | null
  valor_cotizado: number | null
  probabilidad_cierre: number | null
  servicios_ids: string[]
  categoria_interes_id: string | null
  categoria_interes_nombre: string | null
  causa_perdida_principal_id: string | null
  causa_perdida_secundaria_id: string | null
  competidor_mencionado: string | null
  fecha_ultima_actividad: string | null
  /** Cuándo pasó a cierre_ganado / cierre_perdido. */
  fecha_cierre?: string | null
  activo: boolean
  created_at: string
  lead_score: number
  lead_score_desglose: LeadScoreDesglose
  /** Campos propios de la empresa, por clave. */
  propiedades_custom: PropiedadesCustom
  /** Venta ganada con un servicio recurrente que todavía no tiene contrato. */
  contrato_pendiente?: boolean
}

/** Fila de tablero: mismos campos de `oportunidad` más nombres ya resueltos. */
export type OportunidadKanban = Oportunidad & {
  contacto: { id: string; nombre_completo: string }
  empresa: { id: string; nombre: string } | null
  ejecutivo: { id: string; nombre_completo: string }
}

export type PipelineScope = "mio" | "equipo"

export type OportunidadCreate = {
  nombre?: string | null
  contacto_id: string
  empresa_id: string | null
  valor_referencial?: number | null
  servicios_ids?: string[] | null
  categoria_interes_id?: string | null
}

export type OportunidadUpdate = {
  nombre?: string | null
  contacto_id?: string
  empresa_id?: string | null
  valor_referencial?: number | null
  servicios_ids?: string[] | null
  categoria_interes_id?: string | null
  /** 0–100. Ajuste manual dentro de la etapa: el próximo cambio de etapa lo vuelve al default. */
  probabilidad_cierre?: number
  /** Solo las claves que cambian. */
  propiedades_custom?: PropiedadesCustom
}
