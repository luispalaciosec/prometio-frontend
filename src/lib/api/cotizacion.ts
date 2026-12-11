/**
 * Fachada de cotizaciones. Apunta al backend real (GET/POST /cotizaciones).
 */
import { getOportunidad } from "@/lib/api/oportunidad"
import { apiFetch, apiFetchBlob } from "@/lib/api-client"
import type { AccionCotizacion } from "@/lib/cotizacion-transiciones"
import { puedeVerDesgloseCotizacion } from "@/lib/pipeline-acceso"
import type {
  CotizacionConLineas,
  CotizacionEstado,
  CotizacionVersion,
  PlantillaCotizacion,
  PreviewAprobacion,
  SugerirLineasResponse,
} from "@/types/cotizacion"
import type { LineaCotizacionCalculada } from "@/types/linea-cotizacion"
import type { Perfil } from "@/types/perfil"

export type { AccionCotizacion } from "@/lib/cotizacion-transiciones"

export type CrearLineaInput = {
  perfil: Perfil
  cotizacion_id: string
  servicio_id: string | null
  proveedor_id?: string | null
  costo_proveedor?: number | null
  margen_pct?: number | null
  comision_agencia_pct?: number | null
  cantidad?: number
  descripcion?: string | null
  precio_venta_base_manual?: number | null
  justificacion_precio?: string | null
  categoria_servicio_id?: string | null
}

export type ActualizarLineaInput = {
  perfil: Perfil
  cotizacion_id: string
  id: string
  proveedor_id?: string | null
  costo_proveedor?: number | null
  margen_pct?: number | null
  comision_agencia_pct?: number | null
  cantidad?: number
  descripcion?: string | null
  precio_venta_base_manual?: number | null
  justificacion_precio?: string | null
  categoria_servicio_id?: string | null
}

export type PdfCotizacionVariante = "cliente" | "interno"

const TRANSICION_PATH: Record<AccionCotizacion, string> = {
  enviar: "enviar",
  aprobar_preparacion: "aprobar-preparacion",
  rechazar_preparacion: "rechazar-preparacion",
  marcar_aprobada: "marcar-aprobada",
  marcar_rechazada: "marcar-rechazada",
  marcar_vencida: "marcar-vencida",
  marcar_por_facturar: "marcar-por-facturar",
  marcar_facturada: "marcar-facturada",
}

export { listProveedores } from "@/lib/api/proveedor"

export type ListCotizacionesQuery = {
  oportunidad_id?: string
  q?: string
  estado?: CotizacionEstado | null
}

export function listCotizaciones(query: ListCotizacionesQuery = {}): Promise<CotizacionConLineas[]> {
  const params = new URLSearchParams()
  if (query.oportunidad_id) {
    params.set("oportunidad_id", query.oportunidad_id)
  }
  const q = query.q?.trim()
  if (q) {
    params.set("q", q)
  }
  if (query.estado) {
    params.set("estado", query.estado)
  }
  const qs = params.toString()
  return apiFetch(`/cotizaciones${qs ? `?${qs}` : ""}`)
}

export function getCotizacion(id: string, _perfil: Perfil): Promise<CotizacionConLineas> {
  return apiFetch(`/cotizaciones/${id}`)
}

export function createCotizacion(
  oportunidad_id: string,
  _perfil: Perfil,
): Promise<CotizacionConLineas> {
  return apiFetch("/cotizaciones", {
    method: "POST",
    body: JSON.stringify({ oportunidad_id }),
  })
}

export function createLinea(input: CrearLineaInput): Promise<LineaCotizacionCalculada> {
  const body: Record<string, unknown> = {
    servicio_id: input.servicio_id,
    proveedor_id: input.proveedor_id ?? null,
    costo_proveedor: input.costo_proveedor ?? null,
    margen_pct: input.margen_pct ?? null,
    comision_agencia_pct: input.comision_agencia_pct ?? null,
    cantidad: input.cantidad ?? 1,
    descripcion: input.descripcion ?? null,
    precio_venta_base_manual: input.precio_venta_base_manual ?? null,
    justificacion_precio: input.justificacion_precio ?? null,
  }
  // Línea a medida: backend exige UUID. Con catálogo no enviar — se hereda del servicio.
  if (input.servicio_id == null) {
    body.categoria_servicio_id = input.categoria_servicio_id ?? null
  }
  return apiFetch(`/cotizaciones/${input.cotizacion_id}/lineas`, {
    method: "POST",
    body: JSON.stringify(body),
  })
}

export type LineaCostoWrite = {
  proveedor_id?: string | null
  descripcion?: string | null
  monto: number
}

export type LineaCostoPatch = {
  proveedor_id?: string | null
  descripcion?: string | null
  monto?: number
}

export function addLineaCosto(
  cotizacionId: string,
  lineaId: string,
  body: LineaCostoWrite,
): Promise<LineaCotizacionCalculada> {
  return apiFetch(`/cotizaciones/${cotizacionId}/lineas/${lineaId}/costos`, {
    method: "POST",
    body: JSON.stringify(body),
  })
}

export function updateLineaCosto(
  cotizacionId: string,
  lineaId: string,
  costoId: string,
  body: LineaCostoPatch,
): Promise<LineaCotizacionCalculada> {
  return apiFetch(`/cotizaciones/${cotizacionId}/lineas/${lineaId}/costos/${costoId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  })
}

export function deleteLineaCosto(
  cotizacionId: string,
  lineaId: string,
  costoId: string,
): Promise<LineaCotizacionCalculada> {
  return apiFetch(`/cotizaciones/${cotizacionId}/lineas/${lineaId}/costos/${costoId}`, {
    method: "DELETE",
  })
}

export function updateLinea(input: ActualizarLineaInput): Promise<LineaCotizacionCalculada> {
  const body: Record<string, unknown> = {}
  if ("proveedor_id" in input) {
    body.proveedor_id = input.proveedor_id ?? null
  }
  if (input.costo_proveedor !== undefined) {
    body.costo_proveedor = input.costo_proveedor
  }
  if (input.margen_pct !== undefined) {
    body.margen_pct = input.margen_pct
  }
  if (input.comision_agencia_pct !== undefined) {
    body.comision_agencia_pct = input.comision_agencia_pct
  }
  if (input.cantidad !== undefined) {
    body.cantidad = input.cantidad
  }
  if ("descripcion" in input) {
    body.descripcion = input.descripcion ?? null
  }
  if ("precio_venta_base_manual" in input) {
    body.precio_venta_base_manual = input.precio_venta_base_manual ?? null
  }
  if ("justificacion_precio" in input) {
    body.justificacion_precio = input.justificacion_precio ?? null
  }
  if ("categoria_servicio_id" in input) {
    body.categoria_servicio_id = input.categoria_servicio_id ?? null
  }
  return apiFetch(`/cotizaciones/${input.cotizacion_id}/lineas/${input.id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  })
}

export function deleteLinea(input: {
  perfil: Perfil
  cotizacion_id: string
  id: string
}): Promise<void> {
  return apiFetch(`/cotizaciones/${input.cotizacion_id}/lineas/${input.id}`, { method: "DELETE" })
}

export function enviarCotizacion(id: string, _perfil: Perfil): Promise<CotizacionConLineas> {
  return apiFetch(`/cotizaciones/${id}/enviar`, { method: "POST" })
}

export function getPreviewAprobacion(cotizacionId: string): Promise<PreviewAprobacion> {
  return apiFetch(`/cotizaciones/${cotizacionId}/preview-aprobacion`)
}

/** Cotizaciones ganadas de toda la organización para partir de una (el vendedor no ve las ajenas en la lista). */
export function listPlantillasCotizacion(q?: string): Promise<PlantillaCotizacion[]> {
  const params = new URLSearchParams()
  const termino = q?.trim()
  if (termino) {
    params.set("q", termino)
  }
  const qs = params.toString()
  return apiFetch(`/cotizaciones/plantillas${qs ? `?${qs}` : ""}`)
}

export function duplicarCotizacion(
  cotizacionId: string,
  oportunidadIdDestino: string,
): Promise<CotizacionConLineas> {
  return apiFetch(`/cotizaciones/${cotizacionId}/duplicar`, {
    method: "POST",
    body: JSON.stringify({ oportunidad_id_destino: oportunidadIdDestino }),
  })
}

/** Todas las versiones de la negociación, la original incluida, ordenadas por versión. */
export function listVersionesCotizacion(cotizacionId: string): Promise<CotizacionVersion[]> {
  return apiFetch(`/cotizaciones/${cotizacionId}/versiones`)
}

/** Copia la cotización y sus líneas como la versión siguiente. 409 en borrador y preparación. */
export function crearNuevaVersionCotizacion(cotizacionId: string): Promise<CotizacionConLineas> {
  return apiFetch(`/cotizaciones/${cotizacionId}/nueva-version`, { method: "POST" })
}

export function sugerirLineasCotizacion(
  cotizacionId: string,
  descripcionPedido: string,
): Promise<SugerirLineasResponse> {
  return apiFetch(`/cotizaciones/${cotizacionId}/sugerir-lineas`, {
    method: "POST",
    body: JSON.stringify({ descripcion_pedido: descripcionPedido }),
  })
}

export function aprobarPreparacion(id: string, _perfil: Perfil): Promise<CotizacionConLineas> {
  return apiFetch(`/cotizaciones/${id}/aprobar-preparacion`, { method: "POST" })
}

export function rechazarPreparacion(id: string, _perfil: Perfil): Promise<CotizacionConLineas> {
  return apiFetch(`/cotizaciones/${id}/rechazar-preparacion`, { method: "POST" })
}

export function marcarAprobada(id: string, _perfil: Perfil): Promise<CotizacionConLineas> {
  return apiFetch(`/cotizaciones/${id}/marcar-aprobada`, { method: "POST" })
}

export function marcarRechazada(id: string, _perfil: Perfil): Promise<CotizacionConLineas> {
  return apiFetch(`/cotizaciones/${id}/marcar-rechazada`, { method: "POST" })
}

export function marcarVencida(id: string, _perfil: Perfil): Promise<CotizacionConLineas> {
  return apiFetch(`/cotizaciones/${id}/marcar-vencida`, { method: "POST" })
}

export function ejecutarTransicion(
  id: string,
  _perfil: Perfil,
  accion: Exclude<AccionCotizacion, "marcar_facturada">,
): Promise<CotizacionConLineas> {
  return apiFetch(`/cotizaciones/${id}/${TRANSICION_PATH[accion]}`, { method: "POST" })
}

/** Desde aprobada o por_facturar. El número de factura es obligatorio. */
export function marcarFacturada(id: string, numeroFactura: string): Promise<CotizacionConLineas> {
  return apiFetch(`/cotizaciones/${id}/${TRANSICION_PATH.marcar_facturada}`, {
    method: "POST",
    body: JSON.stringify({ numero_factura: numeroFactura.trim() }),
  })
}

function abrirBlob(blob: Blob, filename: string, modo: "descargar" | "ver") {
  const url = URL.createObjectURL(blob)
  if (modo === "descargar") {
    const link = document.createElement("a")
    link.href = url
    link.download = filename
    link.click()
    URL.revokeObjectURL(url)
    return
  }
  window.open(url, "_blank", "noopener")
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export async function abrirPdfCotizacion(input: {
  id: string
  perfil: Perfil
  variante: PdfCotizacionVariante
}): Promise<void> {
  const cotizacion = await getCotizacion(input.id, input.perfil)
  const oportunidad = await getOportunidad(cotizacion.oportunidad_id, input.perfil)
  if (input.variante === "interno" && !puedeVerDesgloseCotizacion(input.perfil, oportunidad.ejecutivo_id)) {
    throw new Error("No tienes permiso para ver el PDF interno")
  }
  const path =
    input.variante === "interno"
      ? `/cotizaciones/${input.id}/pdf-interno`
      : `/cotizaciones/${input.id}/pdf-cliente`
  const { blob, filename } = await apiFetchBlob(path)
  const fallback = input.variante === "interno" ? `${cotizacion.numero}-interno.pdf` : `${cotizacion.numero}.pdf`
  abrirBlob(blob, filename ?? fallback, input.variante === "interno" ? "ver" : "descargar")
}
