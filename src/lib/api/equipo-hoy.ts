import { apiFetch } from "@/lib/api-client"
import type { EquipoHoy, MetaSemanal } from "@/types/equipo-hoy"

export function getEquipoHoy(): Promise<EquipoHoy> {
  return apiFetch("/equipo-hoy")
}

export function listMetasSemanales(): Promise<MetaSemanal[]> {
  return apiFetch("/metas-semanales")
}

export function guardarMetaSemanal(input: MetaSemanal): Promise<MetaSemanal> {
  return apiFetch("/metas-semanales", { method: "PUT", body: JSON.stringify(input) })
}
