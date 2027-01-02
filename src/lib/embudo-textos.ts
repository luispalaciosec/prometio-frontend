import { formatNumero, formatPorcentaje } from "@/lib/regional"
import type { EtapaConversion } from "@/types/embudo"

/** Si alguna etapa tiene conversión esperada, el servidor solo compara las que la tienen. */
export const hayEsperada = (etapas: EtapaConversion[]) => etapas.some((e) => e.conversion_esperada_pct != null)

/** Si alguna quedó sin comparar. Las reglas son las del servidor (`_mas_debil` en app/core/embudo.py). */
export const faltaComparar = (etapas: EtapaConversion[]) =>
  etapas.some(
    (e) => e.base < 10 || e.abiertas * 2 > e.base || (hayEsperada(etapas) && e.conversion_esperada_pct == null),
  )

/** «1 venta», «3 ventas». */
export const contar = (n: number, uno: string, varios: string) => `${formatNumero(n)} ${n === 1 ? uno : varios}`

/** «3 menos», «2 más», «igual». */
export function diferencia(ahora: number, antes: number): string {
  if (ahora === antes) {
    return "igual"
  }
  return `${formatNumero(Math.abs(ahora - antes))} ${ahora > antes ? "más" : "menos"}`
}

/** Cuánto falta para la meta, o que se cumplió. En una semana terminada, en pasado. */
export function textoMeta(cantidad: number, meta: number, enCurso: boolean): string {
  const faltan = meta - cantidad
  if (faltan <= 0) {
    return `Meta de ${formatNumero(meta)} cumplida`
  }
  const verbo = enCurso ? (faltan === 1 ? "Falta" : "Faltan") : faltan === 1 ? "Faltó" : "Faltaron"
  return `${verbo} ${formatNumero(faltan)} para la meta de ${formatNumero(meta)}`
}

/** «47,6%», «60%»: con un decimal solo si lo tiene. */
export const porcentaje = (valor: number) => formatPorcentaje(valor, Number.isInteger(valor) ? 0 : 1)

export function textoDias(dias: number): string {
  return dias < 1 ? "Menos de 1 día" : contar(dias, "día", "días")
}
