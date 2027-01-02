import { apiFetch } from "@/lib/api-client"

export type ReporteProblema = {
  texto: string
  /** Solo la ruta, sin parámetros. */
  pantalla: string
  navegador: string
  ultimo_error?: string
}

export function enviarReporte(reporte: ReporteProblema): Promise<void> {
  return apiFetch<void>("/reportes-problema", { method: "POST", body: JSON.stringify(reporte) })
}
