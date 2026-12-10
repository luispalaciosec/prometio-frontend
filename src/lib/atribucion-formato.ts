import { ApiError } from "@/lib/api-client"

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

/** «3,5×»: cuánto se vendió por cada dólar gastado. */
export function formatRetorno(valor: number | null): string {
  return valor == null ? "—" : `${new Intl.NumberFormat("es-EC", { maximumFractionDigits: 2 }).format(valor)}×`
}

/** Fecha de hoy (o hace `diasAtras`) en Ecuador, como AAAA-MM-DD. */
export function fechaEcuador(diasAtras = 0): string {
  const ahora = Date.now() - 5 * 3_600_000 - diasAtras * 86_400_000
  return new Date(ahora).toISOString().slice(0, 10)
}

export function mensajeDeError(error: unknown, porDefecto: string): string {
  if (error instanceof ApiError) {
    return error.status === 404 ? "El servidor todavía no tiene esta función (falta desplegarla)." : error.detail
  }
  return porDefecto
}
