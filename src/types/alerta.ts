import type { EtapaPipelineCodigo } from "./etapa-pipeline"

export const ESTADOS_ALERTA = ["alerta", "escalada"] as const

export type EstadoAlerta = (typeof ESTADOS_ALERTA)[number]

export type MotivoAlerta =
  | "sin_actividad_reciente"
  | "sin_proxima_actividad"
  | "actividad_vencida"
  | "tiempo_en_etapa"

export type Alerta = {
  oportunidad_id: string
  etapa: EtapaPipelineCodigo
  ejecutivo_id: string
  contacto_id: string
  empresa_id: string | null
  /** La empresa o, si no hay, la persona. Un servidor anterior no lo trae. */
  cliente_nombre?: string | null
  fecha_ultima_actividad: string
  horas_transcurridas: number
  umbral_alerta_horas: number | null
  /** Las dos anteriores cuentan solo el horario de atención de la empresa. */
  horas_habiles?: boolean
  estado_alerta: EstadoAlerta
  motivos?: MotivoAlerta[]
  dias_en_etapa?: number | null
  max_dias_en_etapa?: number | null
}
