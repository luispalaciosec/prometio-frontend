import { formatDateOnly } from "@/lib/datetime-local"
import { leerMonto, mensajeMonto, textoEditableMonto } from "@/lib/monto-escrito"
import { formatNumero } from "@/lib/regional"
import type { CampoOportunidad } from "@/types/requisitos"

export function valorVisibleCampo(campo: CampoOportunidad, valor: string | number): string {
  if (campo.tipo === "numero" && typeof valor === "number") {
    return formatNumero(valor)
  }
  return campo.tipo === "fecha" ? formatDateOnly(String(valor)) : String(valor)
}

export function textoEditableCampo(valor: string | number | null | undefined): string {
  return typeof valor === "number" ? textoEditableMonto(valor) : (valor ?? "")
}

export const FECHA_A_MEDIAS = "La fecha está a medias: complétala o bórrala."

/** Una fecha sin terminar llega con el valor vacío: solo el propio campo sabe que hay algo escrito. */
export function fechaAMedias(id: string): boolean {
  return (document.getElementById(id) as HTMLInputElement | null)?.validity?.badInput ?? false
}

/** Lo escrito como lo espera el servidor; vacío es `null` (borrar). */
export function leerCampo(
  campo: CampoOportunidad,
  texto: string,
): { valor: string | number | null; error: string | null } {
  const limpio = texto.trim()
  if (campo.tipo !== "numero" || limpio === "") {
    return { valor: limpio || null, error: null }
  }
  const { valor } = leerMonto(limpio)
  return { valor, error: valor === null ? mensajeMonto(limpio, undefined, "número") : null }
}
