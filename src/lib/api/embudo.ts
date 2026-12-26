import { apiFetch } from "@/lib/api-client"
import type { EmbudoConversion, EmbudoSemana } from "@/types/embudo"

/** La semana que contiene `dia`; sin él, la que está en curso. */
export function getEmbudoSemana(dia: string | null): Promise<EmbudoSemana> {
  return apiFetch(dia ? `/embudo/semana?${new URLSearchParams({ dia })}` : "/embudo/semana")
}

export function getEmbudoConversion(desde: string, hasta: string): Promise<EmbudoConversion> {
  return apiFetch(`/embudo/conversion?${new URLSearchParams({ desde, hasta })}`)
}
