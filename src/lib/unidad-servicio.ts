import type { ModeloCobro, Servicio } from "@/types/servicio"

/** La unidad de un servicio cobrado «Por unidad» (obligatoria) o recurrente (opcional). */
export const LARGO_MAX_UNIDAD = 40

type ConUnidad = Pick<Servicio, "modelo_cobro" | "unidad" | "unidad_plural">

export const admiteUnidad = (modelo: ModeloCobro) => modelo === "por_unidad" || modelo === "fee_recurrente"

const VOCALES = "aeiouáéíóú"
const SIN_TILDE: Record<string, string> = { á: "a", é: "e", í: "i", ó: "o", ú: "u" }

function pluralPalabra(palabra: string): string {
  if (!palabra) {
    return ""
  }
  const ultima = palabra.slice(-1).toLowerCase()
  if ("aeiouáéó".includes(ultima)) {
    return `${palabra}s`
  }
  if (ultima === "z") {
    return `${palabra.slice(0, -1)}ces`
  }
  if (ultima === "s" || ultima === "x") {
    // «mes» → «meses»; con más de una sílaba («análisis») no cambia.
    const vocales = [...palabra.toLowerCase()].filter((letra) => VOCALES.includes(letra)).length
    return vocales > 1 ? palabra : `${palabra}es`
  }
  // «sesión» → «sesiones»: la tilde de la última sílaba se pierde.
  return `${palabra.replace(/[áéíóú](?=[ns]$)/, (vocal) => SIN_TILDE[vocal])}es`
}

/** Plural propuesto; en «hora de uso» cambia solo la primera palabra. Se puede corregir a mano. */
export function sugerirPlural(unidad: string): string {
  const [nucleo, ...resto] = unidad.trim().split(" de ")
  const palabras = nucleo.split(" ")
  return [palabras.map(pluralPalabra).join(" "), ...resto].join(" de ")
}

/** Al escribir la unidad el plural la sigue, salvo que la persona lo haya corregido. */
export function cambiarUnidad<T extends ConUnidad>(servicio: T, unidad: string): T {
  const plural = servicio.unidad_plural ?? ""
  const sigue = plural === "" || plural === sugerirPlural(servicio.unidad ?? "")
  return { ...servicio, unidad, unidad_plural: sigue ? sugerirPlural(unidad) : plural }
}

/** Por qué no se puede guardar (mismas reglas que el servidor), o `null`. */
export function errorUnidad(servicio: ConUnidad, precio: number | null): string | null {
  if (!admiteUnidad(servicio.modelo_cobro)) {
    return null
  }
  const unidad = servicio.unidad?.trim() ?? ""
  const plural = servicio.unidad_plural?.trim() ?? ""
  if (unidad.length > LARGO_MAX_UNIDAD || plural.length > LARGO_MAX_UNIDAD) {
    return `La unidad y su plural admiten hasta ${LARGO_MAX_UNIDAD} caracteres.`
  }
  if (servicio.modelo_cobro === "por_unidad") {
    if (!unidad || !plural) {
      return "Escribe la unidad y su plural."
    }
    if (precio === null) {
      return "Escribe el precio por unidad."
    }
  } else if (Boolean(unidad) !== Boolean(plural)) {
    return "Escribe la unidad y su plural, o deja los dos vacíos."
  }
  return null
}

/**
 * Lo que viaja al guardar. Sin unidad no se manda nada (un backend sin la migración 0111 no la conoce);
 * si el servicio la tenía guardada, `null` para borrarla.
 */
export function unidadParaGuardar(
  servicio: ConUnidad,
  teniaUnidad: boolean,
): { unidad?: string | null; unidad_plural?: string | null } {
  const unidad = admiteUnidad(servicio.modelo_cobro) ? servicio.unidad?.trim() : ""
  if (unidad) {
    return { unidad, unidad_plural: servicio.unidad_plural?.trim() || null }
  }
  return teniaUnidad ? { unidad: null, unidad_plural: null } : { unidad: undefined, unidad_plural: undefined }
}
