import { fromDatetimeLocalValue } from "@/lib/datetime-local"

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
