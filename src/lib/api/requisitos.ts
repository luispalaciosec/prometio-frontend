import { ApiError, apiFetch } from "@/lib/api-client"
import type { EtapaPipelineCodigo } from "@/types/etapa-pipeline"
import type { CampoOportunidad, Requisitos } from "@/types/requisitos"

/** Un servidor anterior a las reglas por etapa responde 404. */
function sinRuta<T>(valor: T) {
  return (error: unknown): T => {
    if (error instanceof ApiError && error.status === 404) {
      return valor
    }
    throw error
  }
}

/** Qué falta para mover la oportunidad a `etapa`; `null` si el servidor todavía no lo sabe decir. */
export function getRequisitos(
  oportunidadId: string,
  etapa: EtapaPipelineCodigo,
  causaPerdidaId?: string,
): Promise<Requisitos | null> {
  const query = new URLSearchParams({ etapa })
  if (causaPerdidaId) {
    query.set("causa_perdida_id", causaPerdidaId)
  }
  return apiFetch<Requisitos | null>(`/oportunidades/${oportunidadId}/requisitos?${query}`).catch(sinRuta(null))
}

/** Todos, en orden, también los desactivados. */
export function listCamposOportunidad(): Promise<CampoOportunidad[]> {
  return apiFetch<CampoOportunidad[]>("/config/campos-oportunidad").catch(sinRuta([]))
}
