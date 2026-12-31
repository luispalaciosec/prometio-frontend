import { ApiError } from "@/lib/api-client"
import type { ProgramaIa } from "@/types/conexion-ia"

export const PROGRAMAS_IA: Record<ProgramaIa, { nombre: string; empresa: string }> = {
  claude: { nombre: "Claude", empresa: "Anthropic" },
  chatgpt: { nombre: "ChatGPT", empresa: "OpenAI" },
}

/** Lo que se comparte se dice igual al encender, al conectar y al permitir. */
export const QUE_CONSULTA_IA = "ventas, metas, actividades, contactos, empresas, cotizaciones y alertas"
export const QUE_NO_SE_ENVIA_IA =
  "No se envían costos ni márgenes, ni los campos de correo y teléfono. Las notas del equipo sí se envían y pueden contener esos datos."

/** Por qué falló algo que se puede repetir. Un fallo de red llega en inglés («Failed to fetch»): no se muestra tal cual. */
export function motivoPasajero(error: unknown): string {
  if (error instanceof ApiError) {
    return error.status === 429 || error.explicado
      ? error.message
      : "prometIO no pudo responder. Prueba de nuevo en un momento."
  }
  return "Revisa tu conexión a internet y prueba de nuevo."
}
