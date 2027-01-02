export const TIPOS_ACTIVIDAD = [
  "llamada",
  "whatsapp",
  "visita",
  "videollamada",
  "email",
  "tarea_interna",
  "atender_lead",
] as const

export type TipoActividad = (typeof TIPOS_ACTIVIDAD)[number]

export const TIPO_ACTIVIDAD_LABELS: Record<TipoActividad, string> = {
  llamada: "Llamada",
  whatsapp: "WhatsApp",
  visita: "Visita",
  videollamada: "Videollamada",
  email: "Correo",
  tarea_interna: "Tarea interna",
  atender_lead: "Atender cliente nuevo",
}

/** Por dónde se habló con la persona: lo que se puede registrar en dos toques. */
export const CANALES = ["llamada", "whatsapp", "visita", "videollamada", "email"] as const

export type Canal = (typeof CANALES)[number]

export type Resultado = "le_interesa" | "pidio_tiempo" | "no_contesto" | "no_le_interesa"

/** Cómo se dice cada respuesta: en una reunión nadie «contesta». */
export function etiquetaResultado(resultado: Resultado, tipo: TipoActividad): string {
  const reunion = tipo === "visita" || tipo === "videollamada"
  return {
    le_interesa: "Le interesa",
    pidio_tiempo: "Pidió tiempo",
    no_contesto: reunion ? "No asistió" : "No contestó",
    no_le_interesa: "No le interesa",
  }[resultado]
}

/** `atender_lead` lo crea el sistema cuando entra un lead: no se ofrece al crear una actividad a mano. */
export const TIPOS_ACTIVIDAD_MANUALES = TIPOS_ACTIVIDAD.filter((tipo) => tipo !== "atender_lead")

export type Actividad = {
  id: string
  organizacion_id: string
  tipo: TipoActividad
  contacto_id: string | null
  /** Lo calcula el servidor, también si el contacto está inactivo. */
  contacto_nombre?: string | null
  /** Solo en la lista. */
  contacto_telefono?: string | null
  oportunidad_id: string | null
  responsable_id: string
  programada_para: string | null
  reportada_en: string | null
  feedback: string | null
  comentario?: string | null
  /** La creó el sistema: próximo paso de una etapa, seguimiento de una venta o lo que sigue a un registro. */
  automatica?: "etapa" | "seguimiento" | "siguiente" | null
  /** Cómo fue. Con la migración 0121 del backend, igual que los tres de abajo. */
  resultado?: Resultado | null
  /** El registro del que nació. */
  origen_actividad_id?: string | null
  /** Una persona la cambió después de que el sistema la creó. */
  modificada_en?: string | null
  pospuesta_veces?: number
  audio_url: string | null
  google_calendar_event_id: string | null
  google_meet_url: string | null
  google_calendar_sync_error: string | null
  created_at: string
  /** Solo en «Atender lead»: cómo se eligió al responsable. */
  asignado_via?: "regla" | "metodo_base" | "respaldo" | "manual" | null
  asignado_regla_id?: string | null
}

/** Una venta a la que se puede atar lo que se registra. */
export type VentaAbierta = { id: string; nombre: string; ejecutivo_id: string }

export const ASIGNADO_VIA_LABELS: Record<NonNullable<Actividad["asignado_via"]>, string> = {
  regla: "Asignado por una regla",
  metodo_base: "Asignado por el método base",
  respaldo: "Asignado al respaldo",
  manual: "Reasignado a mano",
}
