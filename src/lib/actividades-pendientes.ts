import { diaEmpresa } from "@/lib/regional"
import type { Actividad } from "@/types/actividad"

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

/** La ficha donde se trabaja: la venta o, sin ella, el contacto. */
export function destinoActividad({ oportunidad_id, contacto_id }: Actividad): string | null {
  return oportunidad_id ? `/pipeline/${oportunidad_id}` : contacto_id ? `/contactos/${contacto_id}` : null
}

export const idBotonHecho = (id: string) => `ya-lo-hice-${id}`
