import { apiFetch } from "@/lib/api-client"
import type {
  AgruparAtribucion,
  GastoPauta,
  GastoPautaNuevo,
  InicioMarketing,
  ModeloAtribucion,
  ReporteAtribucion,
} from "@/types/atribucion"

export function getReporteAtribucion(filtro: {
  desde: string
  hasta: string
  agrupar_por: AgruparAtribucion
  modelo: ModeloAtribucion
}): Promise<ReporteAtribucion> {
  return apiFetch(`/atribucion/reporte?${new URLSearchParams(filtro)}`)
}

export function listGastoPauta(desde: string, hasta: string): Promise<GastoPauta[]> {
  return apiFetch(`/atribucion/gasto?${new URLSearchParams({ desde, hasta })}`)
}

export function crearGastoPauta(gasto: GastoPautaNuevo): Promise<GastoPauta> {
  return apiFetch("/atribucion/gasto", { method: "POST", body: JSON.stringify(gasto) })
}

export function eliminarGastoPauta(id: string): Promise<void> {
  return apiFetch(`/atribucion/gasto/${id}`, { method: "DELETE" })
}

export function importarGastoPauta(csv: string): Promise<{ importados: number; monto_total: number }> {
  return apiFetch("/atribucion/gasto/importar", {
    method: "POST",
    headers: { "Content-Type": "text/csv; charset=utf-8" },
    body: csv,
  })
}

export function getInicioMarketing(): Promise<InicioMarketing> {
  return apiFetch("/atribucion/inicio-marketing")
}
