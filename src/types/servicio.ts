export type Pilar = "marca" | "crecimiento" | "transformacion" | "transversal"

export const PILAR_LABELS: Record<Pilar, string> = {
  marca: "Marca",
  crecimiento: "Crecimiento",
  transformacion: "Transformación",
  transversal: "Transversal",
}

export type ModeloCobro = "por_hora" | "fee_fijo" | "fee_recurrente" | "por_unidad"

export const MODELO_COBRO_LABELS: Record<ModeloCobro, string> = {
  por_hora: "Por hora",
  fee_fijo: "Fee fijo",
  fee_recurrente: "Servicio recurrente",
  por_unidad: "Por unidad",
}

export type ServicioEstado = "borrador" | "activo" | "archivado"

export const SERVICIO_ESTADO_LABELS: Record<ServicioEstado, string> = {
  borrador: "Borrador",
  activo: "Activo",
  archivado: "Archivado",
}

export type ServicioFase = {
  nombre: string
  orden: number
  hito_pago: string
}

export type ServicioConfigFee = {
  monto: number
  duracion_minima: number
  ciclo_renovacion: string
}

/** JSONB `estimacion_interna_por_rol`: clave = tarifa_interna.id. */
export type EstimacionInterna = {
  cantidad: number
}

export type EstimacionInternaPorRol = Record<string, EstimacionInterna>

export type Servicio = {
  id: string
  organizacion_id: string
  nombre: string
  descripcion: string | null
  categoria_id: string | null
  categoria_nombre?: string | null
  pilar: Pilar | null
  modelo_cobro: ModeloCobro
  tiene_fases: boolean
  precio_base_cliente: number | null
  /** «licencia» / «licencias»: obligatorias en «Por unidad», opcionales en recurrente, nulas en el resto. */
  unidad?: string | null
  unidad_plural?: string | null
  estimacion_interna_por_rol: EstimacionInternaPorRol | null
  fases: ServicioFase[] | null
  config_fee: ServicioConfigFee | null
  margen_default_pct: number | null
  comision_sugerida_min_pct: number | null
  comision_sugerida_max_pct: number | null
  tipos_documento_requeridos: string[] | null
  requiere_documento_alcance: boolean
  estado: ServicioEstado
  created_by: string
  created_at: string
  contifico_producto_id?: string | null
}
