import { fromDatetimeLocalValue } from "@/lib/datetime-local"
import { horaEmpresa, hoyEmpresa, instanteEmpresa } from "@/lib/regional"

export const FALTA_FECHA = "Elige qué día y a qué hora."
export const FALTA_VENTA = "Elige para qué venta fue."

/** `null` si está vacía o no es una fecha. */
export function leerFecha(raw: string): string | null {
  try {
    return fromDatetimeLocalValue(raw)
  } catch {
    return null
  }
}

/** Un día y una hora de la empresa, como están en los campos. */
export type DiaHora = { dia: string; hora: string }

/** El instante elegido, o qué decirle si falta algo o ya pasó. */
export function leerDiaHora({ dia, hora }: DiaHora): { instante: string } | { error: string } {
  if (!dia || !hora) {
    return { error: FALTA_FECHA }
  }
  const instante = instanteEmpresa(dia, hora)
  return Date.parse(instante) < Date.now() ? { error: "Ese momento ya pasó. Elige otro." } : { instante }
}

/** Para no empezar de cero: hoy, la próxima hora en punto; otro día, las 10. */
export function horaSugerida(dia: string): string {
  if (dia !== hoyEmpresa()) {
    return "10:00"
  }
  const siguiente = Number(horaEmpresa(new Date().toISOString()).slice(0, 2)) + 1
  return siguiente > 23 ? "" : `${String(siguiente).padStart(2, "0")}:00`
}
