import { ApiError } from "@/lib/api-client"
import type { ConexionIa, ConexionIaDeEquipo, EstadoConexionIa } from "@/types/conexion-ia"

/** Pruebas: lo que responde `GET /conexion-ia`. */
export function estadoIa<C extends ConexionIa>(cambios: Partial<EstadoConexionIa<C>> = {}): EstadoConexionIa<C> {
  return {
    encendida: true,
    puede_conectar: true,
    direccion: "https://api.ejemplo.com/mcp",
    conexiones: [],
    ...cambios,
  }
}

export const MIA: ConexionIa = {
  id: "c1",
  programa: "claude",
  creada_en: "2026-12-28T02:00:00Z",
  ultimo_uso_en: null,
}

export const DE_ANA: ConexionIaDeEquipo = { ...MIA, persona: "Ana Pérez" }
export const DE_LUIS: ConexionIaDeEquipo = { ...MIA, id: "c2", programa: "chatgpt", persona: "Luis Mora" }

/** Pruebas: un error con el motivo escrito por el servidor. */
export function explicado(status: number, detail: string) {
  const error = new ApiError(status, detail)
  error.explicado = true
  return error
}
