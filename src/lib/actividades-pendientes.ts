import { conPersona, diaCompleto, estadoDe, sinPersona } from "@/lib/mi-dia"
import { diaEmpresa, horaEmpresa, hoyEmpresa, localeEmpresa, sumarDias } from "@/lib/regional"
import { type Actividad, type TipoActividad } from "@/types/actividad"
import type { TareaDia } from "@/types/mi-dia"

export const GRUPOS = [
  { clave: "atrasadas", nombre: "Atrasadas" },
  { clave: "hoy", nombre: "Hoy" },
  { clave: "proximas", nombre: "Próximas" },
] as const

export type Grupo = (typeof GRUPOS)[number]["clave"]

/** Por día de la empresa, como Mi día y Equipo hoy: lo de hoy sigue en «Hoy» aunque ya pasara su hora. */
export function grupoDe({ programada_para }: Pick<Actividad, "programada_para">, ahora: number): Grupo {
  if (!programada_para) {
    return "proximas"
  }
  const [dia, hoy] = [diaEmpresa(programada_para), diaEmpresa(new Date(ahora).toISOString())]
  return dia < hoy ? "atrasadas" : dia === hoy ? "hoy" : "proximas"
}

/** Cuánto lleva esperando algo sin hacer, con las palabras de Mi día. `null` = todavía no le toca. */
export function demoraDe(tipo: string, cuando: string): { texto: string; alerta: boolean } | null {
  if (Date.parse(cuando) >= Date.now()) {
    return null
  }
  const hoy = hoyEmpresa()
  const decir = (estado: TareaDia["estado"]) => estadoDe({ estado, cuando } as TareaDia, hoy)
  if (tipo === "atender_lead") {
    return { texto: decir("espera"), alerta: true }
  }
  return diaEmpresa(cuando) === hoy
    ? { texto: "Ya pasó la hora", alerta: false }
    : { texto: decir("atrasada"), alerta: true }
}

/** «jue 31, 10:00»: lo que va después de «Atrasada 2 días». */
export function diaCorto(instante: string): string {
  const dia = new Intl.DateTimeFormat(localeEmpresa(), { weekday: "short", day: "numeric", timeZone: "UTC" })
  return `${dia.format(new Date(`${diaEmpresa(instante)}T00:00:00Z`)).replace(/[.,]/g, "")}, ${horaEmpresa(instante)}`
}

/** La atrasada más reciente primero; las demás por hora, y sin fecha al final. */
export function ordenarGrupo(grupo: Grupo, filas: Actividad[]): Actividad[] {
  const hora = ({ programada_para }: Actividad) => (programada_para ? Date.parse(programada_para) : Infinity)
  return filas.toSorted((a, b) => {
    const [x, y] = [hora(a), hora(b)]
    return x === y ? 0 : (x < y ? -1 : 1) * (grupo === "atrasadas" ? -1 : 1)
  })
}

/** «Llama a Pablo Cruz» o, si no es con nadie, lo que dice la tarea: nunca solo «Llamada». */
export const queHacer = (tipo: TipoActividad, persona: string | null | undefined, comentario?: string | null) =>
  persona ? conPersona(tipo, persona) : sinPersona(tipo, comentario)

/** «el jueves 7 de enero», para leer dentro de una frase; con el año si no es este. */
export function diaDicho(dia: string): string {
  const texto = diaCompleto(dia)
  const anio = dia.slice(0, 4)
  return `el ${texto.charAt(0).toLocaleLowerCase()}${texto.slice(1)}${anio === hoyEmpresa().slice(0, 4) ? "" : ` de ${anio}`}`
}

/** «hoy, 10:00», «ayer, 10:00» o «el jueves 7 de enero, 10:00», con el día y la hora de la empresa. */
export function cuandoDicho(instante: string): string {
  const dia = diaEmpresa(instante)
  const hoy = hoyEmpresa()
  const cerca = { [sumarDias(hoy, -1)]: "ayer", [hoy]: "hoy", [sumarDias(hoy, 1)]: "mañana" }[dia]
  return `${cerca ?? diaDicho(dia)}, ${horaEmpresa(instante)}`
}

/** La ficha donde se trabaja: la venta o, sin ella, el contacto. */
export function destinoActividad({ oportunidad_id, contacto_id }: { oportunidad_id: string | null; contacto_id?: string | null }): string | null {
  return oportunidad_id ? `/pipeline/${oportunidad_id}` : contacto_id ? `/contactos/${contacto_id}` : null
}

export const idBotonFecha = (id: string) => `cambiar-fecha-${id}`
export const idBotonHecho = (id: string) => `ya-lo-hice-${id}`

/** Se agrega al «Listo» si Google Calendar no aceptó el cambio. */
export const avisoGoogle = (fila: Actividad, siFalla: string) => (fila.google_calendar_sync_error ? ` ${siFalla}` : "")
