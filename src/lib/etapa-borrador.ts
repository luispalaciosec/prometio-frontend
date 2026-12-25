import type { EtapaPipelineCambios } from "@/lib/config-api"
import { leerMonto, mensajeMonto } from "@/lib/monto-escrito"
import type { EtapaPipeline } from "@/types/etapa-pipeline"

/** Lo escrito y sin guardar de una etapa. Solo tiene los campos que ya no coinciden con lo guardado. */
export type BorradorEtapa = {
  nombre?: string
  se_entra_cuando?: string
  se_avanza_cuando?: string
  se_pierde_cuando?: string
  quien_responde?: string
  umbral_alerta_horas?: string
  max_dias_en_etapa?: string
  probabilidad_cierre_default_pct?: string
  exige_proxima_actividad?: boolean
}
export type CampoEtapa = keyof BorradorEtapa
export type CampoTexto = Exclude<CampoEtapa, "exige_proxima_actividad">
export type ErroresEtapa = Partial<Record<CampoEtapa, string>>

export const MAX_NOMBRE = 40
export const MAX_TEXTO = 200

/** De arriba abajo, como se ven: el primero con error recibe el foco. */
export const CAMPOS_ETAPA: CampoEtapa[] = [
  "nombre",
  "se_entra_cuando",
  "se_avanza_cuando",
  "se_pierde_cuando",
  "quien_responde",
  "umbral_alerta_horas",
  "max_dias_en_etapa",
  "exige_proxima_actividad",
  "probabilidad_cierre_default_pct",
]

export const idCampo = (etapaId: string, campo: CampoEtapa) => `etapa-${etapaId}-${campo}`

export const idBoton = (etapaId: string, cual: "abrir" | "quitar" | -1 | 1) => `etapa-${etapaId}-boton-${cual}`

/** Los botones quedan enfocables mientras no se pueden usar, para no perder el foco del teclado. */
export const INACTIVO = "aria-disabled:cursor-default aria-disabled:opacity-50"

export function textoGuardado(etapa: EtapaPipeline, campo: CampoTexto): string {
  return String(etapa[campo] ?? "")
}

export function textoCampo(etapa: EtapaPipeline, borrador: BorradorEtapa | undefined, campo: CampoTexto): string {
  return borrador?.[campo] ?? textoGuardado(etapa, campo)
}

/** Con las reglas de los montos de toda la app. `null` si está vacío, `NaN` si no es un número o es ambiguo («1.000»). */
export function leerNumero(texto: string): number | null {
  if (!texto.trim()) {
    return null
  }
  return /^[-+\d.,\s]+$/.test(texto) ? (leerMonto(texto).valor ?? Number.NaN) : Number.NaN
}

/** Si lo escrito se puede leer de dos formas, cómo escribirlo; si no, el error del campo. */
export function errorDeNumero(texto: string, delCampo: string): string {
  return (leerMonto(texto).ambiguo && mensajeMonto(texto, undefined, "número")) || delCampo
}

/** Como compara el servidor: sin tildes, mayúsculas ni espacios de los lados. */
export const normalizado = (nombre: string) =>
  nombre
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .trim()
    .toLowerCase()

export function errorDeNombre(nombre: string, otros: string[]): string | undefined {
  if (!nombre.trim()) {
    return "Escribe el nombre de la etapa."
  }
  if (nombre.trim().length > MAX_NOMBRE) {
    return `Usa ${MAX_NOMBRE} caracteres como máximo.`
  }
  if (otros.some((otro) => normalizado(otro) === normalizado(nombre))) {
    return "Ya existe una etapa con ese nombre."
  }
}

/** «1.000» no se explica como en los demás números: ni 1000 vale aquí. */
export function errorDeProbabilidad(texto: string): string | undefined {
  const valor = leerNumero(texto)
  return valor != null && valor >= 0 && valor <= 100
    ? undefined
    : "Escribe un número entre 0 y 100."
}

/** Lo que hay que mandar de esta etapa y lo que está mal escrito. `otros`: los nombres de las demás. */
export function revisarBorrador(
  etapa: EtapaPipeline,
  borrador: BorradorEtapa,
  otros: string[],
): { cambios: EtapaPipelineCambios; errores: ErroresEtapa } {
  const cambios: EtapaPipelineCambios = {}
  const errores: ErroresEtapa = {}

  if (borrador.nombre !== undefined) {
    const error = errorDeNombre(borrador.nombre, otros)
    if (error) {
      errores.nombre = error
    } else if (borrador.nombre.trim() !== etapa.nombre) {
      cambios.nombre = borrador.nombre.trim()
    }
  }
  for (const campo of ["se_entra_cuando", "se_avanza_cuando", "se_pierde_cuando", "quien_responde"] as const) {
    const texto = borrador[campo]?.trim()
    if (texto === undefined) {
      continue
    }
    if (texto.length > MAX_TEXTO) {
      errores[campo] = `Usa ${MAX_TEXTO} caracteres como máximo (tienes ${texto.length}).`
    } else if (texto !== (etapa[campo] ?? "")) {
      cambios[campo] = texto || null
    }
  }
  if (borrador.umbral_alerta_horas !== undefined) {
    const horas = leerNumero(borrador.umbral_alerta_horas)
    if (horas != null && !(horas >= 0)) {
      errores.umbral_alerta_horas = errorDeNumero(
        borrador.umbral_alerta_horas,
        "Escribe un número de horas, o déjalo vacío.",
      )
    } else if (horas !== etapa.umbral_alerta_horas) {
      cambios.umbral_alerta_horas = horas
    }
  }
  if (borrador.max_dias_en_etapa !== undefined) {
    const dias = leerNumero(borrador.max_dias_en_etapa)
    if (dias != null && !(Number.isInteger(dias) && dias >= 1 && dias <= 3650)) {
      errores.max_dias_en_etapa = errorDeNumero(
        borrador.max_dias_en_etapa,
        "Escribe un número entero de días, de 1 a 3650.",
      )
    } else if (dias !== (etapa.max_dias_en_etapa ?? null)) {
      cambios.max_dias_en_etapa = dias
    }
  }
  if (borrador.exige_proxima_actividad !== undefined) {
    cambios.exige_proxima_actividad = borrador.exige_proxima_actividad
  }
  if (borrador.probabilidad_cierre_default_pct !== undefined) {
    const valor = leerNumero(borrador.probabilidad_cierre_default_pct)
    const error = errorDeProbabilidad(borrador.probabilidad_cierre_default_pct)
    if (error) {
      errores.probabilidad_cierre_default_pct = error
    } else if (valor !== etapa.probabilidad_cierre_default_pct) {
      cambios.probabilidad_cierre_default_pct = valor!
    }
  }
  return { cambios, errores }
}

/**
 * El servidor no admite dos etapas con el mismo nombre ni un momento: si una toma el nombre que otra deja, va primero la
 * que lo deja. En `enCirculo`, las que se los intercambian: ningún orden sirve.
 */
export function ordenarPorNombre<T extends { etapa: EtapaPipeline; cambios: EtapaPipelineCambios }>(
  envios: T[],
): { enOrden: T[]; enCirculo: T[] } {
  const laQueDeja = ({ etapa, cambios }: T) => {
    const nuevo = cambios.nombre && normalizado(cambios.nombre)
    return nuevo
      ? envios.find((otro) => otro.etapa !== etapa && otro.cambios.nombre && normalizado(otro.etapa.nombre) === nuevo)
      : undefined
  }
  const enOrden: T[] = []
  const vistos = new Set<T>()
  const agregar = (envio: T) => {
    if (vistos.has(envio)) {
      return
    }
    vistos.add(envio)
    const antes = laQueDeja(envio)
    if (antes) {
      agregar(antes)
    }
    enOrden.push(envio)
  }
  envios.forEach(agregar)
  const enCirculo = envios.filter((envio) => {
    let siguiente = laQueDeja(envio)
    for (let i = 0; siguiente && siguiente !== envio && i < envios.length; i++) {
      siguiente = laQueDeja(siguiente)
    }
    return siguiente === envio
  })
  return { enOrden, enCirculo }
}

/** Las etapas que se intercambian el nombre con esta, ella incluida: cada una escribió el nombre guardado de la siguiente. */
export function mismoIntercambio(
  etapa: EtapaPipeline,
  etapas: EtapaPipeline[],
  borradores: Record<string, BorradorEtapa | undefined>,
): string[] {
  const ids: string[] = []
  let actual: EtapaPipeline | undefined = etapa
  while (actual && !ids.includes(actual.id)) {
    ids.push(actual.id)
    const escrito: string = normalizado(textoCampo(actual, borradores[actual.id], "nombre"))
    actual = etapas.find((otra) => normalizado(otra.nombre) === escrito)
  }
  return ids
}

/** Solo los campos que no coinciden con lo guardado. */
export function soloCambios(etapa: EtapaPipeline, borrador: BorradorEtapa): BorradorEtapa {
  return Object.fromEntries(
    Object.entries(borrador).filter(([campo, valor]) =>
      campo === "exige_proxima_actividad"
        ? valor !== Boolean(etapa.exige_proxima_actividad)
        : valor !== textoGuardado(etapa, campo as CampoTexto),
    ),
  ) as BorradorEtapa
}

/** Quita del borrador lo que ya se guardó; lo que se siguió escribiendo mientras tanto se queda. */
export function sinLoGuardado(actual: BorradorEtapa, enviado: BorradorEtapa): BorradorEtapa {
  return Object.fromEntries(
    Object.entries(actual).filter(([campo, valor]) => enviado[campo as CampoEtapa] !== valor),
  ) as BorradorEtapa
}
