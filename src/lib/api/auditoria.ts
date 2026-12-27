import { apiFetch } from "@/lib/api-client"
import type { Auditoria, ListAuditoriaQuery } from "@/types/auditoria"

/** Los registros más recientes y cuántos cumplen los filtros en total: el servidor no los manda todos. */
export async function listAuditoria(
  query: ListAuditoriaQuery = {},
): Promise<{ filas: Auditoria[]; total: number }> {
  const params = new URLSearchParams()
  if (query.perfil_id) {
    params.set("perfil_id", query.perfil_id)
  }
  if (query.accion?.trim()) {
    params.set("accion", query.accion.trim())
  }
  if (query.entidad_tipo?.trim()) {
    params.set("entidad_tipo", query.entidad_tipo.trim())
  }
  if (query.desde) {
    params.set("desde", query.desde)
  }
  if (query.hasta) {
    params.set("hasta", query.hasta)
  }
  const qs = params.toString()
  let total = 0
  const filas = await apiFetch<Auditoria[]>(`/auditoria${qs ? `?${qs}` : ""}`, {}, (response) => {
    total = Number(response.headers.get("X-Total-Count")) || 0
  })
  return { filas, total: Math.max(total, filas.length) }
}
