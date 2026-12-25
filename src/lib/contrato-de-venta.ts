import { listCotizaciones } from "@/lib/api/cotizacion"
import { lineaBorradorVacia, lineasBorradorDesde, type ContratoLineaBorrador } from "@/lib/contrato-lineas-borrador"
import { montoLineaCotizacionSinIva } from "@/lib/cotizacion-montos-ui"
import { COTIZACION_ESTADOS_GANADA } from "@/types/cotizacion"
import type { Oportunidad } from "@/types/oportunidad"
import type { Servicio } from "@/types/servicio"

function borrador(servicio: Servicio, descripcion?: string | null, monto = 0): ContratoLineaBorrador {
  const linea = {
    servicio_id: servicio.id,
    categoria_servicio_id: null,
    descripcion: descripcion?.trim() || servicio.nombre,
  }
  return monto > 0
    ? lineasBorradorDesde([{ ...linea, monto_mensual: Math.round(monto * 100) / 100 }])[0]
    : { ...lineaBorradorVacia(), ...linea }
}

/**
 * Lo que se cobra cada mes en una venta ganada: las líneas recurrentes de su última cotización aprobada o, si no hay,
 * sus servicios recurrentes sin monto. Las cotizaciones que generó un contrato no cuentan.
 */
export async function lineasDeVenta(
  { id, servicios_ids }: Oportunidad,
  servicios: Servicio[],
): Promise<ContratoLineaBorrador[]> {
  const cotizaciones = await listCotizaciones({ oportunidad_id: id }).catch(() => [])
  const recurrente = (servicioId: string | null) =>
    servicios.find((row) => row.id === servicioId && row.modelo_cobro === "fee_recurrente")
  const lineas = cotizaciones
    .filter((row) => COTIZACION_ESTADOS_GANADA.includes(row.estado) && !row.contrato_recurrente_id)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .map((row) => row.lineas.filter((linea) => recurrente(linea.servicio_id)))
    .find((deCotizacion) => deCotizacion.length > 0)
  if (lineas) {
    return lineas.map((linea) =>
      borrador(recurrente(linea.servicio_id)!, linea.descripcion, montoLineaCotizacionSinIva(linea)),
    )
  }
  const deLaVenta = servicios_ids.flatMap((servicioId) => recurrente(servicioId) ?? [])
  return deLaVenta.length > 0 ? deLaVenta.map((servicio) => borrador(servicio)) : [lineaBorradorVacia()]
}
