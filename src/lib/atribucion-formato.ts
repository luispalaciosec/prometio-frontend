import { ApiError } from "@/lib/api-client"
import { formatNumero } from "@/lib/regional"

export const PLATAFORMAS_PAUTA = [
  { value: "meta", label: "Meta" },
  { value: "google", label: "Google" },
  { value: "tiktok", label: "TikTok" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "otra", label: "Otra" },
] as const

export function etiquetaFuente(fuente: string): string {
  if (fuente === "sin_atribucion") {
    return "Sin atribución"
  }
  return PLATAFORMAS_PAUTA.find((p) => p.value === fuente)?.label ?? fuente
}

/** «3,5×»: cuánto se vendió por cada unidad de moneda gastada. */
export function formatRetorno(valor: number | null): string {
  return valor == null ? "—" : `${formatNumero(Number(valor.toFixed(2)))}×`
}

export function mensajeDeError(error: unknown, porDefecto: string): string {
  if (error instanceof ApiError && error.status === 404) {
    return "El servidor todavía no tiene esta función (falta desplegarla)."
  }
  return error instanceof Error ? error.message : porDefecto
}
