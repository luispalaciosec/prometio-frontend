import { accionDe, diaCompleto } from "@/lib/mi-dia"
import { diaEmpresa, horaEmpresa, hoyEmpresa, sumarDias } from "@/lib/regional"
import { TIPO_ACTIVIDAD_LABELS, type Actividad, type TipoActividad } from "@/types/actividad"

export const GRUPOS = [
  { clave: "atrasadas", nombre: "Atrasadas" },
  { clave: "hoy", nombre: "Hoy" },
  { clave: "proximas", nombre: "Próximas" },
] as const

export type Grupo = (typeof GRUPOS)[number]["clave"]

/**
 * Atrasada es que ya pasó su hora. Inicio usa la misma regla, pero deja fuera los clientes nuevos: su total
 * puede ser menor. «Hoy» es el día de la empresa.
 */
export function grupoDe({ programada_para }: Actividad, ahora: number): Grupo {
  if (!programada_para) {
    return "proximas"
  }
  if (Date.parse(programada_para) < ahora) {
    return "atrasadas"
  }
  return diaEmpresa(programada_para) === diaEmpresa(new Date(ahora).toISOString()) ? "hoy" : "proximas"
}

/** La atrasada más reciente primero; las demás por hora, y sin fecha al final. */
export function ordenarGrupo(grupo: Grupo, filas: Actividad[]): Actividad[] {
  const hora = ({ programada_para }: Actividad) => (programada_para ? Date.parse(programada_para) : Infinity)
  return filas.toSorted((a, b) => {
    const [x, y] = [hora(a), hora(b)]
    return x === y ? 0 : (x < y ? -1 : 1) * (grupo === "atrasadas" ? -1 : 1)
  })
}

/** «Llama a Pablo Cruz»: nunca solo «Llamada». */
export const queHacer = (tipo: TipoActividad, persona: string | null | undefined) =>
  persona ? accionDe({ tipo, persona, cliente: null }) : `${TIPO_ACTIVIDAD_LABELS[tipo]} sin contacto`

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
