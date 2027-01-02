import { formatDateOnly } from "@/lib/datetime-local"
import { leerMonto, mensajeMonto, textoEditableMonto } from "@/lib/monto-escrito"
import { formatNumero } from "@/lib/regional"
import type { EtapaPipeline } from "@/types/etapa-pipeline"
import type { CampoOportunidad, PropiedadesCustom } from "@/types/requisitos"

export function valorVisibleCampo(campo: CampoOportunidad, valor: string | number): string {
  if (campo.tipo === "numero" && typeof valor === "number") {
    return formatNumero(valor)
  }
  return campo.tipo === "fecha" ? formatDateOnly(String(valor)) : String(valor)
}

export function textoEditableCampo(valor: string | number | null | undefined): string {
  return typeof valor === "number" ? textoEditableMonto(valor) : (valor ?? "")
}

/** La pregunta al vendedor; sin una propia, se arma con el nombre. */
export const preguntaDeCampo = ({ etiqueta, pregunta }: Pick<CampoOportunidad, "etiqueta" | "pregunta">) =>
  pregunta?.trim() || `¿${etiqueta}?`
export const POR_QUE_SE_PREGUNTA = "Así sabes qué ofrecerle. Queda en la venta."

const lleno = (valor: string | number | null | undefined) => (typeof valor === "string" ? valor.trim() !== "" : valor != null)

const pideDatos = (etapa: EtapaPipeline) => (etapa.nivel_datos ?? "no") !== "no"

/** Alguna etapa pide campos propios: sin eso no hace falta leer cómo se llaman. */
export const pidenCampos = (etapas: EtapaPipeline[]) =>
  etapas.some((etapa) => pideDatos(etapa) && etapa.datos_obligatorios?.some((clave) => clave.startsWith("campo:")))

/** «Falta: …» de una venta en su etapa; cuenta lo mismo que «Mi día»: los campos propios activos sin llenar. */
export function textoDeLoQueFalta(
  etapa: EtapaPipeline | undefined,
  campos: CampoOportunidad[],
  valores: PropiedadesCustom = {},
): string | null {
  if (!etapa || !pideDatos(etapa)) {
    return null
  }
  const faltan = (etapa.datos_obligatorios ?? []).flatMap((clave) => {
    const campo = campos.find((c) => c.activo && `campo:${c.clave}` === clave)
    return campo && !lleno(valores[campo.clave]) ? [campo.etiqueta] : []
  })
  if (faltan.length === 0) {
    return null
  }
  return `Falta: ${faltan[0]}${faltan.length > 1 ? ` y ${faltan.length - 1} más` : ""}`
}

export const FECHA_A_MEDIAS = "La fecha está a medias: complétala o bórrala."

/** Una fecha sin terminar llega con el valor vacío: solo el propio campo sabe que hay algo escrito. */
export function fechaAMedias(id: string): boolean {
  return (document.getElementById(id) as HTMLInputElement | null)?.validity?.badInput ?? false
}

/** Lo escrito como lo espera el servidor; vacío es `null` (borrar). */
export function leerCampo(
  campo: CampoOportunidad,
  texto: string,
): { valor: string | number | null; error: string | null } {
  const limpio = texto.trim()
  if (campo.tipo !== "numero" || limpio === "") {
    return { valor: limpio || null, error: null }
  }
  const { valor } = leerMonto(limpio)
  return { valor, error: valor === null ? mensajeMonto(limpio, undefined, "número") : null }
}
