import type { Actividad } from "@/types/actividad"
import type { MiDia, Registro, TareaDia } from "@/types/mi-dia"

/** Lunes 4 de enero de 2027, 9:30 en la zona por defecto de las pruebas. */
export const LUNES = new Date("2027-01-04T14:30:00Z")

export const tarea = (i: number, extra: Partial<TareaDia> = {}): TareaDia => ({
  clave: `actividad:a${i}`,
  clase: "actividad",
  estado: "atrasada",
  actividad_id: `a${i}`,
  oportunidad_id: `o${i}`,
  contacto_id: `c${i}`,
  cotizacion_id: null,
  tipo: "llamada",
  persona: `Persona ${i}`,
  cliente: `Empresa ${i}`,
  cuando: "2027-01-02T15:00:00Z",
  por_que: "Quedaste en llamar el sábado.",
  telefono: "0991234567",
  pospuesta_veces: 0,
  en_calendario: false,
  faltan: [],
  ...extra,
})

export const miDia = (extra: Partial<MiDia> = {}): MiDia => ({
  perfil_id: "p1",
  nombre: "Ana Inventada",
  propio: true,
  fecha: "2027-01-04",
  ahora: null,
  despues: [],
  manana: [],
  antiguas: 0,
  hechas_hoy: 0,
  propuesta: null,
  meta: null,
  semana: [],
  ...extra,
})

export const registrada = (extra: Partial<Registro> = {}): Registro => ({
  actividad: { id: "a1", tipo: "llamada", contacto_id: "c1", oportunidad_id: "o1" } as Actividad,
  siguiente: null,
  etapa_movida: null,
  venta_abierta: true,
  faltan: [],
  avance: null,
  ...extra,
})
