import { listCotizaciones } from "@/lib/api/cotizacion"
import { palabraUnidad } from "@/lib/cantidad-unidad"
import { lineaBorradorVacia, lineasBorradorDesde, type ContratoLineaBorrador } from "@/lib/contrato-lineas-borrador"
import { montoLineaCotizacionSinIva } from "@/lib/cotizacion-montos-ui"
import { normalizarParaBusqueda } from "@/lib/lista-filtros"
import { formatMoney, formatNumero } from "@/lib/regional"
import { COTIZACION_ESTADOS_GANADA } from "@/types/cotizacion"
import type { LineaCotizacionCalculada } from "@/types/linea-cotizacion"
import type { Oportunidad } from "@/types/oportunidad"
import type { Servicio } from "@/types/servicio"

const ESCRIBE = "Escribe lo que se cobra cada mes."
const OTRO_PERIODO =
  /\b(horas?|dias?|diari[oa]s?|seman(as?|al|ales)|quincen(as?|al|ales)|meses|(bi|tri|cuatri|se)mes(tres?|tral|trales)|bimensual(es)?|anos?|anual(es|idad)?)\b/

/** El ciclo es texto libre: nombra el mes, ningún otro período y ningún número distinto de 1. */
function esMensual(ciclo: string): boolean {
  const texto = normalizarParaBusqueda(ciclo)
  return (
    /\b(mensual|mensuales|mes)\b/.test(texto) &&
    !OTRO_PERIODO.test(texto) &&
    (texto.match(/\d+/g) ?? []).every((numero) => Number(numero) === 1)
  )
}

function esDeTiempo(unidad: string): boolean {
  const texto = normalizarParaBusqueda(unidad)
  return /\bmes\b/.test(texto) || OTRO_PERIODO.test(texto)
}

function borrador(servicio: Servicio, descripcion: string | null, monto: number | null, origen: string) {
  const linea = {
    servicio_id: servicio.id,
    categoria_servicio_id: null,
    descripcion: descripcion?.trim() || servicio.nombre,
  }
  const base = monto
    ? lineasBorradorDesde([{ ...linea, monto_mensual: monto }])[0]
    : { ...lineaBorradorVacia(), ...linea }
  return { ...base, origen }
}

/** El total de la línea, o vacío si se sabe que no es lo de un mes; siempre con de dónde sale. */
function deCotizacion(linea: LineaCotizacionCalculada, servicio: Servicio, numero: string): ContratoLineaBorrador {
  const { cantidad, unidad, unidad_plural } = linea
  const monto = Math.round(montoLineaCotizacionSinIva(linea) * 100) / 100
  const ciclo = servicio.config_fee?.ciclo_renovacion?.trim()
  const palabra = palabraUnidad(cantidad, unidad, unidad_plural)
  const cuenta = `${formatNumero(cantidad)}${palabra ? ` ${palabra}` : ""} × ${formatMoney(linea.subtotal_con_comision)}`
  const vacia = (motivo: string) => borrador(servicio, linea.descripcion, null, `${motivo} ${ESCRIBE}`)
  if (!(monto > 0)) {
    return vacia(`En ${numero} no tiene precio.`)
  }
  if (ciclo && !esMensual(ciclo)) {
    return vacia(`En ${numero} es ${cuenta} y el ciclo del servicio es «${ciclo}».`)
  }
  if (esDeTiempo(unidad ?? "")) {
    return vacia(`En ${numero} es ${cuenta}.`)
  }
  return borrador(
    servicio,
    linea.descripcion,
    monto,
    `${cuenta} en ${numero}. Revisa que sea lo que se cobra cada mes.`,
  )
}

/**
 * Lo que se cobra cada mes en una venta ganada: las líneas recurrentes de la cotización recién aprobada o de la más
 * reciente que las tenga; si no hay, sus servicios recurrentes sin monto. Las cotizaciones que generó un contrato no
 * cuentan. `aviso`: otras aprobadas también las tienen y el contrato cierra el pendiente de toda la venta.
 */
export async function lineasDeVenta(
  { id, servicios_ids }: Oportunidad,
  servicios: Servicio[],
  recienAprobadaId?: string,
): Promise<{ lineas: ContratoLineaBorrador[]; aviso: string | null }> {
  const cotizaciones = await listCotizaciones({ oportunidad_id: id }).catch(() => null)
  const recurrente = (servicioId: string | null) =>
    servicios.find((row) => row.id === servicioId && row.modelo_cobro === "fee_recurrente")
  const [elegida, ...otras] = (cotizaciones ?? [])
    .filter((row) => COTIZACION_ESTADOS_GANADA.includes(row.estado) && !row.contrato_recurrente_id)
    .filter((row) => row.lineas.some((linea) => recurrente(linea.servicio_id)))
    .sort(
      (a, b) =>
        Number(b.id === recienAprobadaId) - Number(a.id === recienAprobadaId) ||
        Date.parse(b.created_at) - Date.parse(a.created_at),
    )
  if (elegida) {
    const numeros = otras.map((row) => row.numero).join(", ")
    return {
      lineas: elegida.lineas.flatMap((linea) => {
        const servicio = recurrente(linea.servicio_id)
        return servicio ? deCotizacion(linea, servicio, elegida.numero) : []
      }),
      aviso: numeros
        ? `${numeros} también ${otras.length > 1 ? "tienen" : "tiene"} servicios recurrentes. Este contrato cierra el pendiente de toda la venta: agrega aquí sus líneas si también se cobran cada mes.`
        : null,
    }
  }
  const motivo = cotizaciones ? "Ninguna cotización aprobada lo incluye." : "No se pudieron leer las cotizaciones."
  const lineas = servicios_ids.flatMap((servicioId) => {
    const servicio = recurrente(servicioId)
    return servicio ? borrador(servicio, null, null, `${motivo} ${ESCRIBE}`) : []
  })
  return { lineas: lineas.length > 0 ? lineas : [lineaBorradorVacia()], aviso: null }
}
