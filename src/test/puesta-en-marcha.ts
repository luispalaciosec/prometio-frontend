import {
  CLAVES_PASO,
  type ClavePaso,
  type EstadoPaso,
  type EstadoPuestaEnMarcha,
} from "@/types/puesta-en-marcha"

/** Pruebas: la respuesta del servidor. Los pasos que no se nombran quedan pendientes. */
export function estadoPuesta(
  estados: Partial<Record<ClavePaso, EstadoPaso>> = {},
  cambios: Partial<EstadoPuestaEnMarcha> = {},
): EstadoPuestaEnMarcha {
  const pasos = CLAVES_PASO.map((clave) => {
    const estado = estados[clave] ?? "pendiente"
    return { clave, estado, motivo: estado === "listo" ? null : "Falta revisarlo." }
  })
  const listos = pasos.filter((p) => p.estado === "listo").length
  const primero = (estado: EstadoPaso) => pasos.find((p) => p.estado === estado)?.clave
  return {
    activo: true,
    completado_en: listos === pasos.length ? "2026-12-27T10:00:00Z" : null,
    porcentaje: listos * 10,
    listos,
    total: pasos.length,
    siguiente: primero("pendiente") ?? primero("despues") ?? null,
    solo_yo: false,
    respuestas: null,
    pasos,
    recomendados: [],
    ...cambios,
  }
}

/** Pruebas: los diez listos. */
export const todoListo = () =>
  estadoPuesta(Object.fromEntries(CLAVES_PASO.map((clave) => [clave, "listo"])) as Record<ClavePaso, EstadoPaso>)

/** Pruebas: una empresa que no usa el asistente. */
export const puestaInactiva = () => estadoPuesta({}, { activo: false, pasos: [], siguiente: null, total: 10 })
