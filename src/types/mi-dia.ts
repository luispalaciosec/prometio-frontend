import type { Actividad, Canal, Resultado, TipoActividad } from "@/types/actividad"
import type { CampoOportunidad } from "@/types/requisitos"

export type RegistrarInput = {
  /** Lo genera la pantalla: repetir el envío con el mismo no registra otra vez. */
  id: string
  /** La pendiente que se completa. */
  actividad_id?: string
  contacto_id?: string
  oportunidad_id?: string
  /** Sin él, una pendiente conserva el suyo. */
  tipo?: Canal
  /** Falta solo al terminar una tarea interna, o una que no es con nadie. */
  resultado?: Resultado
}

/** Un dato de la venta que falta, con cómo preguntarlo. */
export type CampoPregunta = Pick<CampoOportunidad, "clave" | "etiqueta" | "tipo" | "opciones"> & {
  pregunta: string | null
  sugerencias: string[]
}

export type Avance = { codigo: string; nombre: string; condicion: string | null }

export type AvanceDeVenta = { faltan: CampoPregunta[]; avance: Avance | null }

export type Registro = AvanceDeVenta & {
  actividad: Actividad
  /** `ya_existia`: la persona ya tenía algo agendado y no se creó otra. */
  siguiente: {
    actividad_id: string
    tipo: TipoActividad
    texto: string
    cuando: string
    ya_existia: boolean
    /** Quién la tiene, si no es quien registra. */
    responsable?: string | null
  } | null
  /** Una regla movió la venta con este registro. */
  etapa_movida: { codigo: string; nombre: string } | null
  /** Hay venta, sigue abierta y quien registra la ve. Si falta, no se sabe: como `false`. */
  venta_abierta?: boolean
}

export type TareaDia = {
  clave: string
  clase: "cliente_nuevo" | "actividad" | "sin_proximo_paso" | "cotizacion_sin_respuesta"
  estado: "atrasada" | "espera" | "hoy" | "manana" | "sugerida"
  actividad_id: string | null
  oportunidad_id: string | null
  contacto_id: string | null
  cotizacion_id: string | null
  tipo: TipoActividad
  persona: string | null
  cliente: string | null
  cuando: string | null
  por_que: string
  telefono: string | null
  pospuesta_veces: number
  en_calendario: boolean
  /** Nombres de los datos que faltan. */
  faltan: string[]
}

export type MiDia = {
  perfil_id: string
  nombre: string
  propio: boolean
  fecha: string
  ahora: TareaDia | null
  despues: TareaDia[]
  manana: TareaDia[]
  antiguas: number
  hechas_hoy: number
  propuesta: TareaDia | null
  meta: { meta: number; cerrado: number; fecha_inicio: string; fecha_fin: string } | null
  semana: { codigo: string; nombre: string; tono: string; entradas: number; meta: number }[]
}
