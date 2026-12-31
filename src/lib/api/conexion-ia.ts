/** Conexión con Claude y ChatGPT (`/conexion-ia`). */
import { apiFetch } from "@/lib/api-client"
import type { DecisionConexionIa, SolicitudConexionIa } from "@/types/conexion-ia"

/** Sin respuesta en este plazo, la petición falla como si no hubiera red. */
const PLAZO_MS = 20_000

const ruta = (id: string) => `/conexion-ia/solicitudes/${encodeURIComponent(id)}`

export function getSolicitudConexionIa(id: string): Promise<SolicitudConexionIa> {
  return apiFetch(ruta(id), { signal: AbortSignal.timeout(PLAZO_MS) })
}

export function decidirSolicitudConexionIa(id: string, permitir: boolean): Promise<DecisionConexionIa> {
  return apiFetch(ruta(id), {
    method: "POST",
    body: JSON.stringify({ permitir }),
    signal: AbortSignal.timeout(PLAZO_MS),
  })
}
