import type { Resultado, TipoActividad } from "@/types/actividad"

export const TIPOS_EVENTO_CALENDARIO = ["actividad", "cumpleanos", "vencimiento_cotizacion"] as const

export type TipoEventoCalendario = (typeof TIPOS_EVENTO_CALENDARIO)[number]

export type EventoActividad = {
  tipo: "actividad"
  fecha: string
  actividad_id: string
  tipo_actividad: TipoActividad | string
  reportada: boolean
  oportunidad_id: string | null
  // Los tres faltan si quien mira no puede ver a esa persona.
  contacto_id?: string | null
  contacto_nombre?: string | null
  contacto_telefono?: string | null
  /** Faltan con un servidor anterior. */
  responsable_id?: string | null
  responsable_nombre?: string | null
  google_meet_url?: string | null
  comentario?: string | null
  resultado?: Resultado | null
}

export type EventoCumpleanos = {
  tipo: "cumpleanos"
  fecha: string
  contacto_id: string
  nombre_completo: string
}

export type EventoVencimientoCotizacion = {
  tipo: "vencimiento_cotizacion"
  fecha: string
  cotizacion_id: string
  numero: string
  total: number
  oportunidad_id: string | null
  cliente_nombre?: string | null
}

export type EventoCalendario = EventoActividad | EventoCumpleanos | EventoVencimientoCotizacion

export type CalendarioResponse = {
  desde: string
  hasta: string
  eventos: EventoCalendario[]
}

export type VistaCalendario = "dia" | "semana" | "mes" | "agenda"
