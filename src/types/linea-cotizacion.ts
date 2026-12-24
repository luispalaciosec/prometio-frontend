export type LineaCotizacionCosto = {
  id: string
  linea_cotizacion_id: string
  proveedor_id: string | null
  proveedor_nombre: string | null
  descripcion: string | null
  monto: number
}

export type LineaCotizacion = {
  id: string
  cotizacion_id: string
  servicio_id: string | null
  proveedor_id: string | null
  costo_proveedor: number | null
  costos?: LineaCotizacionCosto[]
  margen_pct: number | null
  comision_agencia_pct: number | null
  cantidad: number
  /** Copia congelada de la unidad del servicio; ausente o `null` = sin unidad. */
  unidad?: string | null
  unidad_plural?: string | null
  descripcion: string | null
  categoria_servicio_id: string | null
  categoria_servicio_nombre?: string | null
  precio_base_cliente_aplicado: number | null
  precio_venta_base_manual: number | null
  justificacion_precio: string | null
}

export type CalculoLinea = {
  precio_venta_base: number
  subtotal_con_comision: number
  total_linea: number
}

export type LineaCotizacionCalculada = LineaCotizacion &
  CalculoLinea & {
    subtotal_linea_extendido: number
    total_linea_extendido: number
  }
