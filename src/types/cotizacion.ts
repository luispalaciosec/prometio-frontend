import type { DocumentoAlcanceResumen } from "./documento-alcance"
import type { LineaCotizacionCalculada } from "./linea-cotizacion"

export const COTIZACION_ESTADOS = [
  "borrador",
  "preparacion",
  "enviada",
  "aprobada",
  "por_facturar",
  "facturado",
  "rechazada",
  "vencida",
] as const

export type CotizacionEstado = (typeof COTIZACION_ESTADOS)[number]

export const COTIZACION_ESTADO_LABELS: Record<CotizacionEstado, string> = {
  borrador: "Borrador",
  preparacion: "En preparación",
  enviada: "Enviada",
  aprobada: "Aprobada",
  por_facturar: "Por facturar",
  facturado: "Facturada",
  rechazada: "Rechazada",
  vencida: "Vencida",
}

/** Ganada = el cliente ya aceptó, esté donde esté la facturación (espejo de ESTADOS_GANADA). */
export const COTIZACION_ESTADOS_GANADA: readonly CotizacionEstado[] = [
  "aprobada",
  "por_facturar",
  "facturado",
]

export type Cotizacion = {
  id: string
  numero: string
  oportunidad_id: string
  estado: CotizacionEstado
  requiere_aprobacion: boolean
  aprobado_por: string | null
  /** Solo al abrir una cotización; el listado no lo resuelve. */
  aprobado_por_nombre?: string | null
  /** Cuándo se marcó como enviada. Falta sin la migración 0120 y es nula en las anteriores. */
  enviada_en?: string | null
  /** Solo en la respuesta al pedir o decidir la aprobación: si salió el correo. */
  aviso_enviado?: boolean | null
  tasa_impuesto_pct_aplicada: number | null
  requiere_documento_alcance?: boolean
  /** Solo con estado `facturado`. */
  numero_factura?: string | null
  /** `YYYY-MM-DD`. Vigencia de la oferta enviada al cliente. */
  valido_hasta?: string | null
  /** Solo si la generó un contrato de servicio recurrente. */
  contrato_recurrente_id?: string | null
  /** `YYYY-MM-DD`, primer día del mes que cubre. */
  periodo_contrato?: string | null
  /** 1 en la original; sube con cada "Nueva versión" de la misma negociación. */
  version?: number
  /** Primera versión de la cadena; null en la original. */
  cotizacion_raiz_id?: string | null
  /** Solo al marcarla aprobada: la venta espera su contrato. */
  contrato_pendiente?: boolean
  created_at: string
}

/** Una versión de la cadena (`GET /cotizaciones/{id}/versiones`), ordenada por `version`. */
export type CotizacionVersion = {
  id: string
  numero: string
  version: number
  estado: CotizacionEstado
  created_at: string
  /** Con IVA: no usar en UI. */
  total_cotizacion: number
  /** Sin IVA: el monto que se muestra. */
  subtotal_cotizacion: number
}

/** En borrador y preparación la cotización se edita directamente: el backend da 409 a "Nueva versión". */
export function admiteNuevaVersion(estado: CotizacionEstado): boolean {
  return estado !== "borrador" && estado !== "preparacion"
}

export type CotizacionConLineas = Cotizacion & {
  /** Solo en el listado (`GET /cotizaciones`): resumen de sus documentos de alcance. */
  documentos_alcance?: DocumentoAlcanceResumen[]
  lineas: LineaCotizacionCalculada[]
  /** Suma de subtotales de línea, sin IVA — uso en pantallas internas. */
  subtotal_cotizacion: number
  /** Total a cobrar al cliente (con IVA). No usar en listados ni sidebar del constructor. */
  total_cotizacion: number
}

export type SugerenciaLineaAsistente = {
  servicio_id: string | null
  servicio_nombre_sugerido: string
  cantidad: number
  descripcion: string
  requiere_proveedor: boolean
  motivo: string
  categoria_servicio_id?: string | null
}

export type SugerirLineasResponse = {
  sugerencias: SugerenciaLineaAsistente[]
}

export type PreviewAprobacion = {
  requiere_aprobacion: boolean
  /** `descuento_proveedor`, `comision_reducida`, `descuento_catalogo`. Un backend anterior no lo manda. */
  motivos?: string[]
}

const MOTIVOS_APROBACION: Record<string, string> = {
  descuento_proveedor: "el descuento de una línea con costo pasa del límite",
  comision_reducida: "la comisión de una línea es menor que la mínima",
  descuento_catalogo: "el precio de una línea está por debajo del catálogo en más del límite",
}

/** Los motivos conocidos en una frase; `null` si no hay ninguno. */
export function explicarMotivosAprobacion(motivos: string[]): string | null {
  return motivos.map((motivo) => MOTIVOS_APROBACION[motivo]).filter(Boolean).join("; ") || null
}

/** Cotización ganada ofrecida como punto de partida (`GET /cotizaciones/plantillas`). Sin costos ni márgenes. */
export type PlantillaCotizacion = {
  id: string
  numero: string
  empresa_nombre: string | null
  oportunidad_nombre: string | null
  /** Hasta 5 servicios o descripciones de las líneas. */
  servicios: string[]
  servicios_total: number
  subtotal_sin_iva: number
  fecha: string
}
