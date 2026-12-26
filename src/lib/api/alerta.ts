/**
 * Fachada de alertas. Apunta al backend real (GET /alertas).
 */
import { apiFetch } from "@/lib/api-client"
import type { Alerta } from "@/types/alerta"
import type { Perfil } from "@/types/perfil"

/** Trae códigos, no nombres: quien los muestre pide también las oportunidades. */
export function listAlertas(_perfil?: Perfil): Promise<Alerta[]> {
  return apiFetch("/alertas")
}
