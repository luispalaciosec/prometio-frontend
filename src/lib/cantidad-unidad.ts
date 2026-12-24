import { formatNumero, type Regional } from "@/lib/regional"
import { leerRegional } from "@/lib/regional-store"

/** «licencia» solo con cantidad exactamente 1; con cualquier otra, «licencias». Sin las dos palabras, `null`. */
export function palabraUnidad(
  cantidad: number | null,
  unidad: string | null | undefined,
  unidadPlural: string | null | undefined,
): string | null {
  if (!unidad || !unidadPlural) {
    return null
  }
  return cantidad === 1 ? unidad : unidadPlural
}

/** «3 licencias», «1,5 horas de uso». Sin unidad, el número tal cual. Espejo de `cantidad_con_unidad` del backend. */
export function cantidadConUnidad(
  cantidad: number,
  unidad: string | null | undefined,
  unidadPlural: string | null | undefined,
  reg: Regional = leerRegional(),
): string {
  const palabra = palabraUnidad(cantidad, unidad, unidadPlural)
  return palabra ? `${formatNumero(cantidad, undefined, reg)} ${palabra}` : String(cantidad)
}
