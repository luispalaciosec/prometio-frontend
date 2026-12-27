import { ApiError, apiFetch } from "@/lib/api-client"
import type { ClavePaso, EstadoPuestaEnMarcha, GuardarPaso, ServicioSugerido } from "@/types/puesta-en-marcha"

const INACTIVA: EstadoPuestaEnMarcha = {
  activo: false,
  completado_en: null,
  porcentaje: 0,
  listos: 0,
  total: 0,
  siguiente: null,
  solo_yo: false,
  respuestas: null,
  pasos: [],
  recomendados: [],
}

/** Un servidor que todavía no tiene la ruta (404) es una empresa sin asistente, no un error. */
export async function getPuestaEnMarcha(): Promise<EstadoPuestaEnMarcha> {
  try {
    return await apiFetch<EstadoPuestaEnMarcha>("/puesta-en-marcha")
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return INACTIVA
    }
    throw error
  }
}

/** Desde una pantalla usa `marcarPaso` (`hooks/use-puesta-en-marcha.ts`), que además actualiza el avance. */
export function guardarPaso(clave: ClavePaso, cuerpo: GuardarPaso): Promise<EstadoPuestaEnMarcha> {
  return apiFetch(`/puesta-en-marcha/${clave}`, { method: "PATCH", body: JSON.stringify(cuerpo) })
}

/** La IA propone servicios; no guarda nada. Puede tardar un par de minutos. */
export async function sugerirServicios(): Promise<ServicioSugerido[]> {
  const { servicios } = await apiFetch<{ servicios: ServicioSugerido[] }>("/puesta-en-marcha/sugerir-servicios", {
    method: "POST",
  })
  return servicios
}
