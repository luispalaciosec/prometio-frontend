/** Conexión con Claude y ChatGPT (`/conexion-ia`). */
import { apiFetch } from "@/lib/api-client"
import type { DecisionConexionIa, SolicitudConexionIa } from "@/types/conexion-ia"

const ruta = (id: string) => `/conexion-ia/solicitudes/${encodeURIComponent(id)}`

export function getSolicitudConexionIa(id: string): Promise<SolicitudConexionIa> {
  return apiFetch(ruta(id))
}

export function decidirSolicitudConexionIa(id: string, permitir: boolean): Promise<DecisionConexionIa> {
  return apiFetch(ruta(id), { method: "POST", body: JSON.stringify({ permitir }) })
}
