import type { ObjetivoRegistro } from "@/components/registro/RegistroRapido"
import { deleteActividad } from "@/lib/api/actividad"
import { ApiError } from "@/lib/api-client"
import { diaEmpresa, horaEmpresa, localeEmpresa, sumarDias } from "@/lib/regional"
import { TIPO_ACTIVIDAD_LABELS, type TipoActividad } from "@/types/actividad"
import type { MiDia, TareaDia } from "@/types/mi-dia"
import type { Perfil } from "@/types/perfil"

export type CanalTelefono = "llamada" | "whatsapp"

/** El botón «Ya lo hice» de una fila. */
export const idHecha = (clave: string) => `hecha-${clave}`

export const AVISO_CALENDARIO = "Bórrala también en tu Google Calendar."

export const primerNombre = (nombre: string) => nombre.trim().split(/\s+/)[0]
export const mayuscula = (texto: string) => texto.charAt(0).toLocaleUpperCase() + texto.slice(1)
export const cuantas = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`

// ---------------------------------------------------------------- días (`AAAA-MM-DD`, de la empresa)
const enUtc = (dia: string) => new Date(`${dia}T00:00:00Z`)
const nombrar = (dia: string, opciones: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(localeEmpresa(), { ...opciones, timeZone: "UTC" }).format(enUtc(dia)).replace(",", "")

const diaSemana = (dia: string) => nombrar(dia, { weekday: "long" })
export const mesDe = (dia: string) => nombrar(dia, { month: "long" })
/** «Lunes 4 de enero». */
export const diaCompleto = (dia: string) => mayuscula(nombrar(dia, { weekday: "long", day: "numeric", month: "long" }))

/** A dónde lleva «Mañana»: el próximo día de lunes a viernes. El servidor usa la misma regla. */
function proximoDia(hoy: string): string {
  let dia = sumarDias(hoy, 1)
  while ([0, 6].includes(enUtc(dia).getUTCDay())) {
    dia = sumarDias(dia, 1)
  }
  return dia
}

/** Un viernes, lo que sigue es «Lunes», no «Mañana»; un botón que solo dijera «Lunes» no se entendería. */
export function nombresProximoDia(hoy: string): { nombre: string; boton: string; pasar: string } {
  const dia = proximoDia(hoy)
  return dia === sumarDias(hoy, 1)
    ? { nombre: "Mañana", boton: "Mañana", pasar: "Pasar a mañana" }
    : { nombre: mayuscula(diaSemana(dia)), boton: `Pasar al ${diaSemana(dia)}`, pasar: `Pasar al ${diaSemana(dia)}` }
}

export const pasoAl = (instante: string) => `Pasó al ${diaSemana(diaEmpresa(instante))}.`

// ---------------------------------------------------------------- textos
export function saludo(nombre: string, cosas: number | null): string {
  const quien = primerNombre(nombre)
  if (cosas === 0) {
    return `Listo por hoy, ${quien}.`
  }
  const hora = Number(horaEmpresa(new Date().toISOString()).slice(0, 2))
  const hola = hora < 5 || hora >= 19 ? "Buenas noches" : hora < 12 ? "Buenos días" : "Buenas tardes"
  const toca = cosas === null ? "" : ` Hoy te ${cosas === 1 ? "toca" : "tocan"} ${cuantas(cosas, "cosa", "cosas")}.`
  return `${hola}, ${quien}.${toca}`
}

const ACCIONES: Record<TipoActividad, string> = {
  llamada: "Llama a",
  whatsapp: "Escríbele a",
  email: "Escríbele a",
  visita: "Visita a",
  videollamada: "Reúnete con",
  tarea_interna: "Tarea con",
  atender_lead: "Atiende a",
}

/** «Llama a Pablo Cruz». Sin persona puede quedar el cliente; sin ninguno, es que la venta ahora es de otra persona. */
export function accionDe({ tipo, persona, cliente }: Pick<TareaDia, "tipo" | "persona" | "cliente">): string {
  if (persona) {
    return `${ACCIONES[tipo]} ${persona}`
  }
  return cliente ? `${TIPO_ACTIVIDAD_LABELS[tipo]}: ${cliente}` : "Tarea sin persona"
}

/** El cliente, si dice algo que el título no dijo. */
export const otroCliente = ({ persona, cliente }: TareaDia) => (persona && cliente !== persona ? cliente : null)

export function estadoDe({ estado, cuando }: TareaDia, hoy: string): string {
  if (estado === "sugerida" || !cuando) {
    return "Sugerencia"
  }
  if (estado === "espera") {
    const minutos = Math.max(1, Math.floor((Date.now() - Date.parse(cuando)) / 60_000))
    const horas = Math.floor(minutos / 60)
    return `Espera hace ${
      minutos < 60 ? `${minutos} min` : horas < 24 ? `${horas} h` : cuantas(Math.floor(horas / 24), "día", "días")
    }`
  }
  if (estado === "atrasada") {
    const dias = Math.round((enUtc(hoy).getTime() - enUtc(diaEmpresa(cuando)).getTime()) / 86_400_000)
    return `Atrasada ${cuantas(dias, "día", "días")}`
  }
  if (estado === "hoy") {
    return `Hoy, ${horaEmpresa(cuando)}`
  }
  // La lista lleva el nombre del próximo día hábil; un viernes también trae lo del sábado.
  const dia = diaEmpresa(cuando)
  return dia === proximoDia(hoy) ? horaEmpresa(cuando) : `${mayuscula(diaSemana(dia))}, ${horaEmpresa(cuando)}`
}

// ---------------------------------------------------------------- qué se puede hacer
/** La ficha donde se trabaja: la venta o, sin ella, la persona. */
export const destinoTarea = ({ oportunidad_id, contacto_id }: TareaDia) =>
  oportunidad_id ? `/pipeline/${oportunidad_id}` : contacto_id ? `/contactos/${contacto_id}` : null

/** A un cliente nuevo hay que responderle hoy, y una sugerencia no tiene fecha que mover. */
export const sePuedePasar = ({ actividad_id, clase, tipo }: TareaDia) =>
  actividad_id !== null && clase !== "cliente_nuevo" && tipo !== "atender_lead"

export const objetivoDe = (tarea: TareaDia, tipo: TipoActividad = tarea.tipo): ObjetivoRegistro => ({
  nombre: tarea.persona ?? "",
  actividadId: tarea.actividad_id ?? undefined,
  contactoId: tarea.contacto_id ?? undefined,
  oportunidadId: tarea.oportunidad_id ?? undefined,
  tipo,
})

/** De quién buscar ventas para elegir. Sin cliente, la tarea ya es de una venta de otra persona: no se le busca otra. */
export const contactoSinVenta = (tarea: TareaDia) =>
  tarea.oportunidad_id || !tarea.cliente ? null : tarea.contacto_id

export async function borrarTarea(perfil: Perfil, id: string): Promise<void> {
  try {
    await deleteActividad({ perfil, id })
  } catch (error) {
    // Ya no estaba: es lo que se quería.
    if (!(error instanceof ApiError && error.status === 404)) {
      throw error
    }
  }
}

/** La terminaron, la borraron o se la pasaron a alguien en otro lado: hay que volver a leer. */
export const yaNoEsta = (error: unknown): error is ApiError =>
  error instanceof ApiError && [403, 404, 409].includes(error.status)

/**
 * Lo nuevo, sin cambiar la tarjeta que alguien puede estar leyendo: lo que iría primero queda primero en «Después».
 * Si su tarea ya no está, o empezó otro día, vale lo nuevo tal cual.
 */
export function conLaMismaTarjeta(previo: MiDia, nuevo: MiDia): MiDia {
  const todas = [nuevo.ahora, ...nuevo.despues].filter((t) => t !== null)
  const ahora = todas.find((t) => t.clave === previo.ahora?.clave)
  return ahora && nuevo.fecha === previo.fecha ? { ...nuevo, ahora, despues: todas.filter((t) => t !== ahora) } : nuevo
}

export function sinTarea(dia: MiDia, clave: string): MiDia {
  const [ahora = null, ...despues] = [dia.ahora, ...dia.despues].filter((t) => t !== null && t.clave !== clave)
  return { ...dia, ahora, despues: despues.filter((t) => t !== null) }
}
