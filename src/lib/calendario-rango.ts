import { destinoActividad, queHacer } from "@/lib/actividades-pendientes"
import { diaCompleto, mayuscula } from "@/lib/mi-dia"
import { TIPO_ACTIVIDAD_LABELS, TIPOS_ACTIVIDAD, type TipoActividad } from "@/types/actividad"
import type { EventoActividad, EventoCalendario, VistaCalendario } from "@/types/calendario"
import { formatRangoDias } from "@/lib/datetime-local"
import { diaEmpresa, hoyEmpresa, localeEmpresa } from "@/lib/regional"

function pad(n: number): string {
  return String(n).padStart(2, "0")
}

export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function fromIsoDate(iso: string): Date {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number)
  return new Date(year, month - 1, day)
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

export function endOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0)
}

/** Lunes de la semana. */
export function startOfWeekMonday(date: Date): Date {
  const day = date.getDay()
  const diff = day === 0 ? -6 : 1 - day
  return addDays(date, diff)
}

export function endOfWeekSunday(date: Date): Date {
  return addDays(startOfWeekMonday(date), 6)
}

/** El día de un evento: una fecha sin hora es esa; un instante, el día en que cae para la empresa. */
export function claveFecha(fecha: string): string {
  return fecha.length > 10 ? diaEmpresa(fecha) : fecha
}

/** `AAAA-MM-DD` de un día que existe. */
export const esDia = (valor: string | null): valor is string =>
  /^\d{4}-\d{2}-\d{2}$/.test(valor ?? "") && toIsoDate(fromIsoDate(valor!)) === valor

export function esTipoActividad(value: string): value is TipoActividad {
  return (TIPOS_ACTIVIDAD as readonly string[]).includes(value)
}

/** Qué es y con quién: «Llama a Inés Paz»; si ya se hizo, «Llamada: Inés Paz». */
export function tituloEvento(evento: EventoCalendario): string {
  if (evento.tipo === "actividad") {
    const { tipo_actividad: tipo, contacto_nombre: persona, comentario, reportada } = evento
    if (!esTipoActividad(tipo)) {
      return persona ? `${tipo}: ${persona}` : tipo
    }
    return reportada && persona ? `${TIPO_ACTIVIDAD_LABELS[tipo]}: ${persona}` : queHacer(tipo, persona, comentario)
  }
  if (evento.tipo === "cumpleanos") {
    return `Cumpleaños de ${evento.nombre_completo}`
  }
  const verbo = evento.fecha < hoyEmpresa() ? "Venció" : "Vence"
  return `${verbo} la cotización ${evento.cliente_nombre ? `de ${evento.cliente_nombre}` : evento.numero}`
}

/** De quién es, si no es de quien mira. */
export const deOtra = (evento: EventoActividad, perfilId?: string) =>
  evento.responsable_id && evento.responsable_id !== perfilId ? evento.responsable_nombre || "De otra persona" : null

/** Para un espacio muy chico, donde el ícono ya dice qué es: solo con quién. */
export function quienEvento(evento: EventoCalendario): string {
  return (
    (evento.tipo === "actividad"
      ? evento.contacto_nombre
      : evento.tipo === "cumpleanos"
        ? evento.nombre_completo
        : evento.cliente_nombre) || tituloEvento(evento)
  )
}

export function rangoDeVista(vista: VistaCalendario, ancla: Date): { desde: string; hasta: string } {
  if (vista === "dia") {
    return { desde: toIsoDate(ancla), hasta: toIsoDate(ancla) }
  }
  if (vista === "semana") {
    return { desde: toIsoDate(startOfWeekMonday(ancla)), hasta: toIsoDate(endOfWeekSunday(ancla)) }
  }
  if (vista === "agenda") {
    return { desde: toIsoDate(startOfMonth(ancla)), hasta: toIsoDate(endOfMonth(ancla)) }
  }
  const first = startOfMonth(ancla)
  const last = endOfMonth(ancla)
  return {
    desde: toIsoDate(startOfWeekMonday(first)),
    hasta: toIsoDate(endOfWeekSunday(last)),
  }
}

/** En cada día, primero lo que no tiene hora. */
const instante = ({ fecha }: EventoCalendario) => (fecha.length > 10 ? Date.parse(fecha) : -Infinity)

export function agruparPorDia(eventos: EventoCalendario[]): Map<string, EventoCalendario[]> {
  const map = new Map<string, EventoCalendario[]>()
  const ordenados = eventos.toSorted((a, b) => {
    const [x, y] = [instante(a), instante(b)]
    return x === y ? 0 : x < y ? -1 : 1
  })
  for (const evento of ordenados) {
    const clave = claveFecha(evento.fecha)
    const bucket = map.get(clave)
    if (bucket) {
      bucket.push(evento)
    } else {
      map.set(clave, [evento])
    }
  }
  return map
}

export type CeldaCalendario = {
  iso: string
  dia: number
  inMonth: boolean
  hoy: boolean
  eventos: EventoCalendario[]
}

export function celdasRango(desde: Date, hasta: Date, anclaMes: Date, eventos: EventoCalendario[]): CeldaCalendario[] {
  const porDia = agruparPorDia(eventos)
  const hoy = hoyEmpresa()
  const celdas: CeldaCalendario[] = []
  for (let cursor = desde; cursor.getTime() <= hasta.getTime(); cursor = addDays(cursor, 1)) {
    const iso = toIsoDate(cursor)
    celdas.push({
      iso,
      dia: cursor.getDate(),
      inMonth: cursor.getMonth() === anclaMes.getMonth() && cursor.getFullYear() === anclaMes.getFullYear(),
      hoy: iso === hoy,
      eventos: porDia.get(iso) ?? [],
    })
  }
  return celdas
}

export function etiquetaPeriodo(vista: VistaCalendario, ancla: Date): string {
  if (vista === "dia") {
    const dia = toIsoDate(ancla)
    const texto = diaCompleto(dia)
    return dia === hoyEmpresa() ? `Hoy, ${texto.charAt(0).toLocaleLowerCase()}${texto.slice(1)}` : texto
  }
  if (vista === "semana") {
    return formatRangoDias(toIsoDate(startOfWeekMonday(ancla)), toIsoDate(endOfWeekSunday(ancla)))
  }
  return mayuscula(ancla.toLocaleDateString(localeEmpresa(), { month: "long", year: "numeric" }))
}

export function moverAncla(vista: VistaCalendario, ancla: Date, direccion: -1 | 1): Date {
  if (vista === "dia" || vista === "semana") {
    return addDays(ancla, direccion * (vista === "dia" ? 1 : 7))
  }
  const ultimo = new Date(ancla.getFullYear(), ancla.getMonth() + direccion + 1, 0)
  return new Date(ultimo.getFullYear(), ultimo.getMonth(), Math.min(ancla.getDate(), ultimo.getDate()))
}

export function destinoCalendario(evento: EventoCalendario): string | null {
  if (evento.tipo === "cumpleanos") {
    return `/contactos/${evento.contacto_id}`
  }
  return destinoActividad(evento.tipo === "actividad" ? evento : { oportunidad_id: evento.oportunidad_id })
}

export function claveEvento(evento: EventoCalendario): string {
  if (evento.tipo === "actividad") {
    return evento.actividad_id
  }
  if (evento.tipo === "cumpleanos") {
    return evento.contacto_id
  }
  return evento.cotizacion_id
}
