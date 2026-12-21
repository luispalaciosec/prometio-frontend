import { leerMonto, mensajeMonto, textoEditableMonto } from "@/lib/monto-escrito"
import type { ContratoLineaInput } from "@/types/contrato-recurrente"

/** Fila en edición: el monto queda como texto hasta enviar. */
export type ContratoLineaBorrador = {
  key: string
  servicio_id: string | null
  categoria_servicio_id: string | null
  descripcion: string
  monto: string
}

let siguienteKey = 0

export function lineaBorradorVacia(): ContratoLineaBorrador {
  siguienteKey += 1
  return {
    key: `linea-${siguienteKey}`,
    servicio_id: null,
    categoria_servicio_id: null,
    descripcion: "",
    monto: "",
  }
}

export function lineasBorradorDesde(lineas: ContratoLineaInput[]): ContratoLineaBorrador[] {
  return lineas.map((linea) => ({
    ...lineaBorradorVacia(),
    servicio_id: linea.servicio_id,
    categoria_servicio_id: linea.categoria_servicio_id,
    descripcion: linea.descripcion,
    monto: textoEditableMonto(linea.monto_mensual),
  }))
}

/** El monto de una línea que no se pudo guardar: qué decirle a la persona y en qué campo. */
export type ErrorMontoLinea = { key: string; mensaje: string }

export const idMontoLinea = (key: string) => `contrato-linea-${key}-monto`

/** El foco va al campo del monto de esa línea (al enviar con un monto que no se puede leer). */
export function enfocarMontoLinea(key: string) {
  document.getElementById(idMontoLinea(key))?.focus()
}

/**
 * Valida como el backend. Devuelve el primer error o las líneas listas para enviar. Si el error es del monto, trae
 * la `key` de la línea: el mensaje va junto a su campo, no en un aviso que se va.
 */
export function validarLineasBorrador(
  lineas: ContratoLineaBorrador[],
): { error: string; key?: string } | { lineas: ContratoLineaInput[] } {
  if (lineas.length === 0) {
    return { error: "Agrega al menos una línea." }
  }
  const salida: ContratoLineaInput[] = []
  for (const [index, linea] of lineas.entries()) {
    const n = index + 1
    if (!linea.servicio_id && !linea.categoria_servicio_id) {
      return { error: `Línea ${n}: elige un servicio o, si es a medida, una categoría.` }
    }
    if (!linea.descripcion.trim()) {
      return { error: `Línea ${n}: falta la descripción.` }
    }
    const { valor: monto } = leerMonto(linea.monto)
    if (monto === null || monto <= 0) {
      return {
        error: mensajeMonto(linea.monto) ?? `Línea ${n}: el monto mensual tiene que ser mayor a 0.`,
        key: linea.key,
      }
    }
    salida.push({
      servicio_id: linea.servicio_id,
      categoria_servicio_id: linea.servicio_id ? null : linea.categoria_servicio_id,
      descripcion: linea.descripcion.trim(),
      monto_mensual: monto,
    })
  }
  return { lineas: salida }
}
