import type { NivelRequisito } from "@/types/requisitos"

export type ConfiguracionGeneral = {
  id: string
  organizacion_id: string
  margen_agencia_default_pct: number
  comision_agencia_default_min_pct: number
  comision_agencia_default_max_pct: number
  umbral_descuento_aprobacion_pct: number
  multiplicador_escalamiento_supervisor: number
  tasa_impuesto_pct: number
  horas_laborales_mes: number
  resend_dashboard_url: string
  exclusiones_default_texto?: string | null
  consideraciones_default_texto?: string | null
  por_que_nosotros_default_texto?: string | null
  requiere_documento_alcance?: boolean
  condiciones_comerciales_texto?: string | null
  dias_validez_cotizacion?: number
  dias_anticipacion_cumpleanos?: number
  metodo_asignacion_leads?: MetodoAsignacionLeads
  linkedin_cooldown_horas?: number
  linkedin_max_criterios_por_corrida?: number
  linkedin_max_perfiles_por_corrida?: number
  contrato_dias_aviso_renovacion?: number
  lead_sla_minutos?: number
  lead_horario_inicio?: number
  lead_horario_fin?: number
  usa_pilares?: boolean
  /** País, moneda, hora y nombres de la empresa (migración 0110). Ausentes (backend sin ella) = Ecuador. */
  pais?: string
  pais_nombre?: string
  moneda?: string
  zona_horaria?: string
  formato_numeros?: "coma" | "punto"
  nombre_impuesto?: string
  nombre_id_fiscal?: string
  prefijo_telefono?: string
  /**
   * `false` cuando la moneda no se puede cambiar: hay cotizaciones enviadas, contratos o ventas ganadas (también
   * desactivados). También es `false` para quien no es administrativo y si la comprobación falla.
   */
  moneda_editable?: boolean
  /** Módulos por empresa. Ausente (backend sin migración 0109) = encendido. */
  modulo_seo?: boolean
  modulo_atribucion?: boolean
  modulo_medicion_ads?: boolean
  modulo_linkedin?: boolean
  modulo_tv?: boolean
  modulo_medios?: boolean
  modulo_contifico?: boolean
  modulo_salud?: boolean
  modulo_proveedores?: boolean
  /** Migración 0111. Ausentes (backend sin ella) = la pantalla no los ofrece. */
  aprobar_descuento_directo?: boolean
  /** Montos «mediano» y «grande» del puntaje de leads; los dos `null` = los de fábrica. */
  score_monto_medio?: number | null
  score_monto_alto?: number | null
  /** Después de una buena conversación, ofrecer pasar de etapa. Ausente en un servidor anterior: no se ofrece. */
  sugerir_avance?: boolean
  /** Migración 0114. Ausentes (backend sin ella) = la pantalla no los ofrece. */
  horas_habiles?: boolean
  resumen_diario?: boolean
  contrato_al_ganar?: boolean
  seguimiento_dias?: number[]
  intentos_nivel?: NivelRequisito
  intentos_whatsapp?: number
  intentos_llamada?: number
  intentos_email?: number
  intentos_dias?: number
  /** Migración 0116: se puede vender a una persona, sin empresa. Ausente = `false`. */
  vende_a_personas?: boolean
  /** Migración 0119: el equipo puede conectar Claude o ChatGPT. Ausente = `false`. */
  conexion_ia?: boolean
}

/** Desde la migración 0102, "geografia" ya no es un método: las provincias son reglas de Asignación de leads. */
export const METODOS_ASIGNACION_LEADS = ["round_robin", "carga_trabajo"] as const

export type MetodoAsignacionLeads = (typeof METODOS_ASIGNACION_LEADS)[number]

export const METODO_ASIGNACION_LEADS_LABELS: Record<MetodoAsignacionLeads, string> = {
  round_robin: "Por turnos",
  carga_trabajo: "Por carga de trabajo",
}

/** Parámetros generales editables desde Configuración → Parámetros generales. */
export type ParametrosGeneralesUpdate = Partial<
  Pick<
    ConfiguracionGeneral,
    | "multiplicador_escalamiento_supervisor"
    | "dias_validez_cotizacion"
    | "condiciones_comerciales_texto"
    | "requiere_documento_alcance"
    | "exclusiones_default_texto"
    | "consideraciones_default_texto"
    | "por_que_nosotros_default_texto"
    | "contrato_dias_aviso_renovacion"
    | "linkedin_cooldown_horas"
    | "linkedin_max_criterios_por_corrida"
    | "linkedin_max_perfiles_por_corrida"
    | "metodo_asignacion_leads"
    | "dias_anticipacion_cumpleanos"
    | "lead_sla_minutos"
    | "lead_horario_inicio"
    | "lead_horario_fin"
    | "usa_pilares"
    | "modulo_seo"
    | "modulo_atribucion"
    | "modulo_medicion_ads"
    | "modulo_linkedin"
    | "modulo_tv"
    | "modulo_medios"
    | "modulo_contifico"
    | "modulo_salud"
    | "modulo_proveedores"
    | "score_monto_medio"
    | "score_monto_alto"
    | "horas_habiles"
    | "sugerir_avance"
    | "resumen_diario"
    | "contrato_al_ganar"
    | "seguimiento_dias"
    | "intentos_nivel"
    | "intentos_whatsapp"
    | "intentos_llamada"
    | "intentos_email"
    | "intentos_dias"
    | "vende_a_personas"
    | "conexion_ia"
  >
>
