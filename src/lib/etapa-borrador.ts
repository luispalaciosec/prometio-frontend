import type { EtapaPipelineCambios } from "@/lib/config-api"
import { leerMonto, mensajeMonto, textoEditableMonto } from "@/lib/monto-escrito"
import type { TipoActividad } from "@/types/actividad"
import type { EtapaPipeline } from "@/types/etapa-pipeline"
import type { NivelRequisito } from "@/types/requisitos"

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
  conversion_esperada_pct?: string
  meta_semanal?: string
  exige_proxima_actividad?: boolean
  nivel_datos?: NivelRequisito
  datos_obligatorios?: string[]
  nivel_proxima_actividad?: NivelRequisito
  tarea_activa?: boolean
  /** Vacío: sin elegir. */
  tarea_tipo?: TipoActividad | ""
  tarea_texto?: string
  tarea_plazo_horas?: string
  /** Vacío: nadie. */
  pasar_a_perfil_id?: string
}
export type CampoEtapa = keyof BorradorEtapa
export type CampoTexto = Exclude<CampoEtapa, "exige_proxima_actividad" | "tarea_activa" | "datos_obligatorios">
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
  "nivel_proxima_actividad",
  "nivel_datos",
  "datos_obligatorios",
  "umbral_alerta_horas",
  "max_dias_en_etapa",
  "exige_proxima_actividad",
  "tarea_activa",
  "tarea_tipo",
  "tarea_plazo_horas",
  "tarea_texto",
  "pasar_a_perfil_id",
  "probabilidad_cierre_default_pct",
  "conversion_esperada_pct",
  "meta_semanal",
]

/** Lo que solo se ve con la tarea encendida, y ella misma. */
const TAREA = ["tarea_activa", "tarea_tipo", "tarea_texto", "tarea_plazo_horas"] as const

export const idCampo = (etapaId: string, campo: CampoEtapa) => `etapa-${etapaId}-${campo}`

export const idBoton = (etapaId: string, cual: "abrir" | "quitar" | -1 | 1) => `etapa-${etapaId}-boton-${cual}`

/** Los botones quedan enfocables mientras no se pueden usar, para no perder el foco del teclado. */
export const INACTIVO = "aria-disabled:cursor-default aria-disabled:opacity-50"

/** Un número, con el decimal de la empresa y de forma que `leerNumero` lo lea igual. */
export function textoGuardado(etapa: EtapaPipeline, campo: CampoTexto): string {
  const valor = etapa[campo]
  if (typeof valor !== "number") {
    return String(valor ?? "")
  }
  const texto = textoEditableMonto(valor)
  return leerMonto(texto).ambiguo ? `${texto}0` : texto // 33,333 podría ser miles; 33,3330 no
}

export function textoCampo(etapa: EtapaPipeline, borrador: BorradorEtapa | undefined, campo: CampoTexto): string {
  return borrador?.[campo] ?? textoGuardado(etapa, campo)
}

/** Lo que se ve de una etapa: lo guardado con lo escrito encima. */
export const nivelDe = (
  etapa: EtapaPipeline,
  borrador: BorradorEtapa | undefined,
  campo: "nivel_datos" | "nivel_proxima_actividad",
): NivelRequisito => borrador?.[campo] ?? etapa[campo] ?? "no"
export const datosDe = (etapa: EtapaPipeline, borrador: BorradorEtapa | undefined): string[] =>
  borrador?.datos_obligatorios ?? etapa.datos_obligatorios ?? []
export const tareaActiva = (etapa: EtapaPipeline, borrador: BorradorEtapa | undefined): boolean =>
  borrador?.tarea_activa ?? Boolean(etapa.tarea_activa)

/** Las tres opciones de un nivel, con lo que pasa en cada una. */
export const niveles = (
  no: string,
  avisa: string,
  bloquea: string,
): { valor: NivelRequisito; titulo: string; detalle: string }[] => [
  { valor: "no", titulo: "No", detalle: no },
  { valor: "avisa", titulo: "Avisa", detalle: avisa },
  { valor: "bloquea", titulo: "Bloquea", detalle: bloquea },
]

/** Los datos pedidos son un conjunto: el orden no cuenta. */
function igual(a: unknown, b: unknown): boolean {
  return Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x) => b.includes(x)) : a === b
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
  revisarReglas(etapa, borrador, cambios, errores)
  if (borrador.probabilidad_cierre_default_pct !== undefined) {
    const valor = leerNumero(borrador.probabilidad_cierre_default_pct)
    const error = errorDeProbabilidad(borrador.probabilidad_cierre_default_pct)
    if (error) {
      errores.probabilidad_cierre_default_pct = error
    } else if (valor !== etapa.probabilidad_cierre_default_pct) {
      cambios.probabilidad_cierre_default_pct = valor!
    }
  }
  if (borrador.conversion_esperada_pct !== undefined) {
    const valor = leerNumero(borrador.conversion_esperada_pct)
    if (valor !== (etapa.conversion_esperada_pct ?? null)) {
      if (valor != null && !(valor > 0 && valor <= 100 && Number(valor.toFixed(2)) === valor)) {
        // Como en la probabilidad: ante «1.000» no se sugiere 1000, que tampoco vale.
        errores.conversion_esperada_pct =
          "Escribe un número mayor que 0 y hasta 100, con dos decimales como máximo, o déjalo vacío."
      } else {
        cambios.conversion_esperada_pct = valor
      }
    }
  }
  if (borrador.meta_semanal !== undefined) {
    const meta = leerNumero(borrador.meta_semanal)
    if (meta != null && !(Number.isInteger(meta) && meta >= 1 && meta <= 9999)) {
      errores.meta_semanal = errorDeNumero(borrador.meta_semanal, "Escribe un número entero de 1 a 9999, o déjalo vacío.")
    } else if (meta !== (etapa.meta_semanal ?? null)) {
      cambios.meta_semanal = meta
    }
  }
  return { cambios, errores }
}

function revisarReglas(etapa: EtapaPipeline, borrador: BorradorEtapa, cambios: EtapaPipelineCambios, errores: ErroresEtapa) {
  if (borrador.nivel_proxima_actividad !== undefined) {
    cambios.nivel_proxima_actividad = borrador.nivel_proxima_actividad
  }
  if (borrador.nivel_datos !== undefined || borrador.datos_obligatorios !== undefined) {
    const nivel = nivelDe(etapa, borrador, "nivel_datos")
    // Sin nivel no se guarda la lista: un campo que siguiera en ella no se podría borrar.
    const datos = nivel === "no" ? [] : datosDe(etapa, borrador)
    if (nivel !== "no" && datos.length === 0) {
      errores.datos_obligatorios = "Elige al menos un dato o marca «No»."
    }
    if (nivel !== (etapa.nivel_datos ?? "no")) {
      cambios.nivel_datos = nivel
    }
    if (!igual(datos, etapa.datos_obligatorios ?? [])) {
      cambios.datos_obligatorios = datos
    }
  }
  const activa = tareaActiva(etapa, borrador)
  if (activa !== Boolean(etapa.tarea_activa)) {
    cambios.tarea_activa = activa
  }
  if (activa && TAREA.some((campo) => borrador[campo] !== undefined)) {
    const tipo = textoCampo(etapa, borrador, "tarea_tipo") as TipoActividad | ""
    const texto = textoCampo(etapa, borrador, "tarea_texto").trim()
    const plazo = textoCampo(etapa, borrador, "tarea_plazo_horas")
    const horas = leerNumero(plazo)
    if (!tipo) {
      errores.tarea_tipo = "Elige el tipo de tarea."
    } else if (tipo !== etapa.tarea_tipo) {
      cambios.tarea_tipo = tipo
    }
    if (!texto) {
      errores.tarea_texto = "Escribe qué hay que hacer."
    } else if (texto.length > MAX_TEXTO) {
      errores.tarea_texto = `Usa ${MAX_TEXTO} caracteres como máximo (tienes ${texto.length}).`
    } else if (texto !== etapa.tarea_texto) {
      cambios.tarea_texto = texto
    }
    if (horas == null || !(Number.isInteger(horas) && horas >= 1 && horas <= 2160)) {
      errores.tarea_plazo_horas = errorDeNumero(plazo, "Escribe un número entero de horas, de 1 a 2160.")
    } else if (horas !== etapa.tarea_plazo_horas) {
      cambios.tarea_plazo_horas = horas
    }
  }
  if (borrador.pasar_a_perfil_id !== undefined) {
    cambios.pasar_a_perfil_id = borrador.pasar_a_perfil_id || null
  }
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
  const guardado = (campo: CampoEtapa) =>
    campo === "exige_proxima_actividad" || campo === "tarea_activa"
      ? Boolean(etapa[campo])
      : campo === "datos_obligatorios"
        ? (etapa.datos_obligatorios ?? [])
        : textoGuardado(etapa, campo)
  return Object.fromEntries(
    Object.entries(borrador).filter(([campo, valor]) => !igual(valor, guardado(campo as CampoEtapa))),
  ) as BorradorEtapa
}

/** Lo escrito dentro de una opción apagada se conserva por si la vuelven a encender, pero no es un cambio. */
export function hayCambiosEn(etapa: EtapaPipeline, borrador: BorradorEtapa | undefined): boolean {
  const ocultos: string[] = [
    ...(nivelDe(etapa, borrador, "nivel_datos") === "no" ? ["datos_obligatorios"] : []),
    ...(tareaActiva(etapa, borrador) ? [] : ["tarea_tipo", "tarea_texto", "tarea_plazo_horas"]),
  ]
  return Object.keys(borrador ?? {}).some((campo) => !ocultos.includes(campo))
}

/** Quita del borrador lo que ya se guardó; lo que se siguió escribiendo mientras tanto se queda. */
export function sinLoGuardado<T extends object>(actual: T, enviado: T): T {
  return Object.fromEntries(
    Object.entries(actual).filter(([campo, valor]) => !igual(enviado[campo as keyof T], valor)),
  ) as T
}
