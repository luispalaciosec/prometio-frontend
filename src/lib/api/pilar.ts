import { ApiError, apiFetch } from "@/lib/api-client"

export type Pilar = {
  /** `null` sin la migración 0111 (o con un backend anterior): solo se puede leer. */
  id: string | null
  /** Lo que se guarda en servicios, categorías y productos. Nunca cambia. */
  clave: string
  nombre: string
  orden: number
  activo: boolean
}

/** Los cuatro de siempre: lo que responde un backend que todavía no tiene `/config/pilares`. */
export const PILARES_DE_HOY: Pilar[] = [
  ["marca", "Marca"],
  ["crecimiento", "Crecimiento"],
  ["transformacion", "Transformación"],
  ["transversal", "Transversal"],
].map(([clave, nombre], i) => ({ id: null, clave, nombre, orden: i + 1, activo: true }))

export async function listPilares(): Promise<Pilar[]> {
  try {
    return await apiFetch<Pilar[]>("/config/pilares")
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return PILARES_DE_HOY
    }
    throw error
  }
}

export function createPilar(nombre: string): Promise<Pilar> {
  return apiFetch("/config/pilares", { method: "POST", body: JSON.stringify({ nombre }) })
}

export function updatePilar(id: string, cambios: Partial<Pick<Pilar, "nombre" | "orden" | "activo">>): Promise<Pilar> {
  return apiFetch(`/config/pilares/${id}`, { method: "PATCH", body: JSON.stringify(cambios) })
}

export function deletePilar(id: string): Promise<void> {
  return apiFetch(`/config/pilares/${id}`, { method: "DELETE" })
}
