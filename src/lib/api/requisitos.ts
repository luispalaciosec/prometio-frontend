import { ApiError, apiFetch } from "@/lib/api-client"
import type { EtapaPipelineCodigo } from "@/types/etapa-pipeline"
import type { CampoOportunidad, EventoRegla, ReglaEtapa, Requisitos } from "@/types/requisitos"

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

export type CampoOportunidadAlta = Pick<CampoOportunidad, "etiqueta" | "tipo"> &
  Partial<Pick<CampoOportunidad, "opciones" | "pregunta" | "sugerencias">>

/** El tipo no se puede cambiar. */
export type CampoOportunidadCambios = Partial<Pick<CampoOportunidad, "etiqueta" | "opciones" | "activo" | "pregunta" | "sugerencias">>

/** Escribir campos y reglas es solo de administrativo; los 409 y 422 traen el motivo en `detail`. */
export function crearCampoOportunidad(alta: CampoOportunidadAlta): Promise<CampoOportunidad> {
  return apiFetch("/config/campos-oportunidad", { method: "POST", body: JSON.stringify(alta) })
}

export function actualizarCampoOportunidad(id: string, cambios: CampoOportunidadCambios): Promise<CampoOportunidad> {
  return apiFetch(`/config/campos-oportunidad/${id}`, { method: "PATCH", body: JSON.stringify(cambios) })
}

export function eliminarCampoOportunidad(id: string): Promise<void> {
  return apiFetch(`/config/campos-oportunidad/${id}`, { method: "DELETE" })
}

export function listReglasEtapa(): Promise<ReglaEtapa[]> {
  return apiFetch<ReglaEtapa[]>("/config/reglas-etapa").catch(sinRuta([]))
}

export function guardarReglaEtapa(evento: EventoRegla, etapa_destino: string | null): Promise<ReglaEtapa> {
  return apiFetch(`/config/reglas-etapa/${evento}`, { method: "PUT", body: JSON.stringify({ etapa_destino }) })
}
