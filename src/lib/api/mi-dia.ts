import { apiFetch } from "@/lib/api-client"
import type { Actividad } from "@/types/actividad"
import type { AvanceDeVenta, MiDia, RegistrarInput, Registro, TareaDia } from "@/types/mi-dia"

const de = (perfilId?: string) => (perfilId ? `?perfil_id=${encodeURIComponent(perfilId)}` : "")

export function registrar(input: RegistrarInput): Promise<Registro> {
  return apiFetch("/mi-dia/registrar", { method: "POST", body: JSON.stringify(input) })
}

/** Qué dato falta y si la venta ya puede avanzar. */
export function getAvance(oportunidadId: string): Promise<AvanceDeVenta> {
  return apiFetch(`/mi-dia/ventas/${oportunidadId}/avance`)
}

export function getMiDia(perfilId?: string): Promise<MiDia> {
  return apiFetch(`/mi-dia${de(perfilId)}`)
}

export function getAntiguas(perfilId?: string): Promise<TareaDia[]> {
  return apiFetch(`/mi-dia/antiguas${de(perfilId)}`)
}

export function pasarAManana(actividadId: string): Promise<Actividad> {
  return apiFetch(`/mi-dia/actividades/${actividadId}/manana`, { method: "POST" })
}
