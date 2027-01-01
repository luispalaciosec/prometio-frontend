/** Conexión con Claude y ChatGPT (`/conexion-ia`). El interruptor va en `updateParametrosGenerales`. */
import { apiFetch } from "@/lib/api-client"
import type {
  ConexionIaDeEquipo,
  DecisionConexionIa,
  EstadoConexionIa,
  InicioIa,
  ProgramaIa,
  SolicitudConexionIa,
} from "@/types/conexion-ia"

/** Sin respuesta en este plazo, la petición falla como si no hubiera red. */
export const PLAZO_MS = 20_000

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

/** Las conexiones propias. */
export function getConexionIa(): Promise<EstadoConexionIa> {
  return apiFetch("/conexion-ia", { signal: AbortSignal.timeout(PLAZO_MS) })
}

/** Abre unos minutos para conectar ese programa. Repetirlo vuelve a empezar la cuenta. */
export function iniciarConexionIa(programa: ProgramaIa): Promise<InicioIa> {
  return apiFetch("/conexion-ia/iniciar", {
    method: "POST",
    body: JSON.stringify({ programa }),
    signal: AbortSignal.timeout(PLAZO_MS),
  })
}

/** Las de todo el equipo. Solo administrativo. */
export function getConexionIaEquipo(): Promise<EstadoConexionIa<ConexionIaDeEquipo>> {
  return apiFetch("/conexion-ia/todas", { signal: AbortSignal.timeout(PLAZO_MS) })
}

/** Corta el acceso al instante. */
export function desconectarIa(id: string): Promise<void> {
  return apiFetch(`/conexion-ia/${encodeURIComponent(id)}`, {
    method: "DELETE",
    signal: AbortSignal.timeout(PLAZO_MS),
  })
}
