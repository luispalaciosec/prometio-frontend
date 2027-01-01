import type { ModeloCobro } from "@/types/servicio"

/** Los diez pasos, en el orden recomendado. */
export const CLAVES_PASO = [
  "uso",
  "empresa",
  "marca",
  "modulos",
  "servicios",
  "precios",
  "equipo",
  "leads",
  "proceso",
  "meta",
] as const

export type ClavePaso = (typeof CLAVES_PASO)[number]

export type EstadoPaso = "listo" | "pendiente" | "despues"

export type PasoPuestaEnMarcha = {
  clave: ClavePaso
  estado: EstadoPaso
  /** Por qué todavía no está listo. */
  motivo: string | null
}

export type RespuestasUso = {
  equipo: "solo" | "equipo"
  cobro: ("proyecto" | "mes" | "unidad")[]
  proveedores: boolean
  clientes: ("empresas" | "personas")[]
  origen: ("web" | "anuncios" | "linkedin" | "otros")[]
}

export type ClaveRecomendado =
  | "google_calendar"
  | "formulario_web"
  | "tipos_documento"
  | "contifico"
  | "medicion_meta"
  | "formularios_meta"
  | "ga4"
  | "asistente_ia"

/** `hecho: null`: no se pudo comprobar. */
export type Recomendado = { clave: ClaveRecomendado; hecho: boolean | null }

export type EstadoPuestaEnMarcha = {
  /** `false`: esta empresa no usa el asistente y no debe ver nada de él. */
  activo: boolean
  completado_en: string | null
  porcentaje: number
  listos: number
  total: number
  siguiente: ClavePaso | null
  solo_yo: boolean
  respuestas: RespuestasUso | null
  pasos: PasoPuestaEnMarcha[]
}

/** Lo que acompaña a la confirmación: `solo_yo` solo en «equipo»; `respuestas` solo en «uso». */
export type DatosConfirmacion = {
  solo_yo?: boolean
  respuestas?: RespuestasUso
}

export type GuardarPaso = DatosConfirmacion & { estado: "confirmado" | "despues" }

export type ServicioSugerido = {
  nombre: string
  descripcion: string | null
  categoria: string | null
  modelo_cobro: ModeloCobro
  unidad: string | null
  unidad_plural: string | null
}
