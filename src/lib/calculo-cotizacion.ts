import type { ConfiguracionGeneral } from "@/types/configuracion-general"
import type { CalculoLinea } from "@/types/linea-cotizacion"

/** Espejo de prometio-backend/app/core/calculo.py */
export function calcularLineaConProveedor(
  costo_proveedor: number,
  margen_pct: number,
  comision_agencia_pct: number,
  tasa_impuesto_pct: number,
): CalculoLinea {
  const precio_venta_base = costo_proveedor * (1 + margen_pct / 100)
  const subtotal_con_comision = precio_venta_base * (1 + comision_agencia_pct / 100)
  const total_linea = subtotal_con_comision * (1 + tasa_impuesto_pct / 100)
  return { precio_venta_base, subtotal_con_comision, total_linea }
}

export function calcularLineaSinProveedor(
  precio_base_cliente: number,
  tasa_impuesto_pct: number,
): CalculoLinea {
  const precio_venta_base = precio_base_cliente
  const subtotal_con_comision = precio_venta_base
  const total_linea = subtotal_con_comision * (1 + tasa_impuesto_pct / 100)
  return { precio_venta_base, subtotal_con_comision, total_linea }
}

/** El precio del catálogo puede llegar como texto. Si no es un número, no hay precio. */
function precioDeCatalogo(valor: number | string | null | undefined): number | null {
  const precio = valor == null || valor === "" ? Number.NaN : Number(valor)
  return Number.isFinite(precio) ? precio : null
}

/** Espejo de `_resolver_precio_sin_proveedor` en prometio-backend/app/routers/cotizacion.py */
export function precioDirectoServicio(servicio: {
  precio_base_cliente: number | null
  modelo_cobro: string
  config_fee: { monto: number } | null
} | undefined): number | null {
  if (!servicio) {
    return null
  }
  if (servicio.precio_base_cliente != null) {
    return precioDeCatalogo(servicio.precio_base_cliente)
  }
  if (servicio.modelo_cobro === "fee_fijo" || servicio.modelo_cobro === "fee_recurrente") {
    return precioDeCatalogo(servicio.config_fee?.monto)
  }
  return null
}

/**
 * Porcentaje bajo el catálogo cuando ese descuento pedirá aprobación; `null` si no la pide. Espejo de la condición
 * `descuento_catalogo` del backend: control encendido, catálogo mayor que 0 y descuento mayor que el umbral (justo
 * en el umbral no la pide). Se redondea a 6 decimales para que el resto binario no cruce el umbral.
 */
export function descuentoQuePideAprobacion(
  precio: number | null,
  precioCatalogo: number | null,
  config: ConfiguracionGeneral | null,
): number | null {
  if (!config?.aprobar_descuento_directo || precio == null || precioCatalogo == null || precioCatalogo <= 0) {
    return null
  }
  const descuento = Math.round(((precioCatalogo - precio) / precioCatalogo) * 100 * 1e6) / 1e6
  return descuento > config.umbral_descuento_aprobacion_pct ? descuento : null
}

/**
 * Un precio distinto al del catálogo pide motivo. Espejo de `_exigir_motivo_de_precio` del backend: se comparan al
 * centavo si los dos son de 1 o más; si no, con tolerancia relativa.
 */
export function pideMotivoDePrecio(precio: number | null, catalogo: number | string | null): boolean {
  const precioCatalogo = precioDeCatalogo(catalogo)
  if (precio == null || precioCatalogo == null || precioCatalogo <= 0) {
    return false
  }
  return Math.min(precio, precioCatalogo) >= 1
    ? precio.toFixed(2) !== precioCatalogo.toFixed(2)
    : Math.abs(precio - precioCatalogo) > 1e-6 * Math.max(Math.abs(precio), precioCatalogo)
}

/** Vacío → null (cambia de camino si es costo_proveedor). "0" → 0. */
export function parseOptionalNumber(raw: string): number | null | "invalid" {
  const trimmed = raw.trim()
  if (trimmed === "") {
    return null
  }
  const value = Number(trimmed)
  if (Number.isNaN(value)) {
    return "invalid"
  }
  return value
}
