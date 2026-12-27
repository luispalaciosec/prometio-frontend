import { ApiError } from "@/lib/api-client"
import type {
  ModoHoja,
  Organizacion,
  OrganizacionUpdate,
  TipografiaDocumentos,
  VistaPreviaMarcaInput,
} from "@/types/organizacion"

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const HEX = /^#[0-9A-Fa-f]{6}$/

/** Lo que se edita en Configuración → Marca, tal como está escrito en los campos. */
export type BorradorMarca = {
  nombre: string
  descripcion: string
  ruc: string
  sitio: string
  email: string
  telefono: string
  primario: string
  secundario: string
  terciario: string
  cuaternario: string
  tipografia: TipografiaDocumentos
  modoHoja: ModoHoja
  margenSuperior: string
  margenInferior: string
}

export type CampoColor = "primario" | "secundario" | "terciario" | "cuaternario"
const CAMPOS_COLOR: readonly CampoColor[] = ["primario", "secundario", "terciario", "cuaternario"]
/** Un campo mal escrito y lo que hay que decir debajo de él. Su control es `marca-<campo>`. */
export type ErrorCampo = { campo: "nombre" | "email" | CampoColor; mensaje: string }
export type CampoMargen = "margenSuperior" | "margenInferior"
/** Lo que puede faltar o estar mal en la hoja propia. */
export type CampoHoja = "archivo" | CampoMargen
export const CAMPOS_HOJA: readonly CampoHoja[] = ["archivo", "margenSuperior", "margenInferior"]

/** Mismos límites que el backend, en centímetros. */
export const LIMITES_MARGEN: Record<CampoMargen, { min: number; max: number }> = {
  margenSuperior: { min: 1, max: 12 },
  margenInferior: { min: 1, max: 10 },
}

export const SIN_HOJA_PROPIA = "Sube tu hoja para poder usar esta opción, o elige otra."

export function borradorDe(org: Organizacion | null): BorradorMarca {
  return {
    nombre: org?.nombre ?? "",
    descripcion: org?.descripcion_negocio ?? "",
    ruc: org?.ruc ?? "",
    sitio: org?.sitio_web_url ?? "",
    email: org?.email ?? "",
    telefono: org?.telefono ?? "",
    primario: org?.color_primario ?? "",
    secundario: org?.color_secundario ?? "",
    terciario: org?.color_terciario ?? "",
    cuaternario: org?.color_cuaternario ?? "",
    tipografia: org?.documentos_tipografia ?? "sistema",
    modoHoja: org?.hoja_modo ?? "ninguna",
    margenSuperior: String(org?.hoja_margen_superior_cm ?? 4),
    margenInferior: String(org?.hoja_margen_inferior_cm ?? 2.6),
  }
}

/** Un backend anterior a la hoja membretada no manda estos campos: la pantalla queda sin esas secciones. */
export function admiteMarcaDocumentos(org: Organizacion | null): boolean {
  return org?.documentos_tipografia !== undefined && org.hoja_modo !== undefined
}

function vacio(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === "" ? null : trimmed
}

function cuerpo(borrador: BorradorMarca): OrganizacionUpdate {
  return {
    nombre: borrador.nombre.trim(),
    descripcion_negocio: vacio(borrador.descripcion),
    ruc: vacio(borrador.ruc),
    sitio_web_url: vacio(borrador.sitio),
    email: vacio(borrador.email),
    telefono: vacio(borrador.telefono),
    color_primario: vacio(borrador.primario),
    color_secundario: vacio(borrador.secundario),
    color_terciario: vacio(borrador.terciario),
    color_cuaternario: vacio(borrador.cuaternario),
    documentos_tipografia: borrador.tipografia,
    hoja_modo: borrador.modoHoja,
    hoja_margen_superior_cm: Number(borrador.margenSuperior),
    hoja_margen_inferior_cm: Number(borrador.margenInferior),
  }
}

/** Los márgenes solo cuentan con la hoja propia: con las otras opciones ni se ven ni viajan. */
function sinMargenesOcultos<T extends VistaPreviaMarcaInput>(cambios: T, borrador: BorradorMarca): T {
  if (borrador.modoHoja !== "propia") {
    delete cambios.hoja_margen_superior_cm
    delete cambios.hoja_margen_inferior_cm
  }
  return cambios
}

/** El selector de color del navegador devuelve minúsculas: `#05729F` y `#05729f` son el mismo color. */
function iguales(campo: string, a: unknown, b: unknown): boolean {
  return campo.startsWith("color_") && typeof a === "string" && typeof b === "string"
    ? a.toLowerCase() === b.toLowerCase()
    : a === b
}

/** Solo lo que cambió: un backend sin una migración no conoce sus columnas y rechazaría todo el guardado. */
export function cambiosDe(borrador: BorradorMarca, org: Organizacion | null): OrganizacionUpdate {
  const guardado = cuerpo(borradorDe(org))
  const cambios = Object.fromEntries(
    Object.entries(cuerpo(borrador)).filter(([campo, valor]) => !iguales(campo, valor, guardado[campo as keyof OrganizacionUpdate])),
  ) as OrganizacionUpdate
  return sinMargenesOcultos(cambios, borrador)
}

/** Llegó otra fila del servidor: lo que la persona no tocó desde `base` se actualiza y lo que editó se conserva. */
export function conservarEdiciones(
  borrador: BorradorMarca,
  base: BorradorMarca,
  nueva: Organizacion,
): BorradorMarca {
  const editado = Object.entries(borrador).filter(([campo, valor]) => valor !== base[campo as keyof BorradorMarca])
  return { ...borradorDe(nueva), ...Object.fromEntries(editado) }
}

export function errorMargen(campo: CampoMargen, value: string): string | null {
  const { min, max } = LIMITES_MARGEN[campo]
  const n = Number(value)
  return value.trim() === "" || !Number.isFinite(n) || n < min || n > max
    ? `Escribe un número entre ${min} y ${max}.`
    : null
}

/** Primer campo mal escrito, en el orden de la pantalla. */
export function problemaCampo(borrador: BorradorMarca, colores = CAMPOS_COLOR): ErrorCampo | null {
  if (borrador.nombre.trim() === "") {
    return { campo: "nombre", mensaje: "Escribe el nombre de la empresa." }
  }
  const email = borrador.email.trim()
  if (email && !EMAIL.test(email)) {
    return { campo: "email", mensaje: "El email de la empresa no es válido." }
  }
  const color = colores.find((campo) => borrador[campo] && !HEX.test(borrador[campo]))
  return color
    ? {
        campo: color,
        mensaje: `El color ${color} no es válido. Escríbelo con # y seis letras o números, por ejemplo #05729F.`,
      }
    : null
}

/** Primer problema de la hoja elegida, con el campo que lo arregla. */
export function problemaHoja(
  borrador: BorradorMarca,
  tieneHoja: boolean,
): { campo: CampoHoja; mensaje: string } | null {
  if (borrador.modoHoja !== "propia") {
    return null
  }
  if (!tieneHoja) {
    return { campo: "archivo", mensaje: SIN_HOJA_PROPIA }
  }
  for (const campo of ["margenSuperior", "margenInferior"] as const) {
    const mensaje = errorMargen(campo, borrador[campo])
    if (mensaje) {
      return { campo, mensaje }
    }
  }
  return null
}

const CAMPOS_EMPRESA = ["nombre", "email", "telefono", "sitio_web_url"] as const

/** El borrador que se prueba. El nombre y el contacto viajan solo si difieren de lo guardado. */
export function vistaPreviaDe(borrador: BorradorMarca, org: Organizacion | null): VistaPreviaMarcaInput {
  const completo = cuerpo(borrador)
  const cambios = cambiosDe(borrador, org)
  return sinMargenesOcultos(
    {
      ...Object.fromEntries(CAMPOS_EMPRESA.filter((campo) => campo in cambios).map((campo) => [campo, cambios[campo]])),
      color_primario: completo.color_primario,
      color_secundario: completo.color_secundario,
      documentos_tipografia: completo.documentos_tipografia,
      hoja_modo: completo.hoja_modo,
      hoja_margen_superior_cm: completo.hoja_margen_superior_cm,
      hoja_margen_inferior_cm: completo.hoja_margen_inferior_cm,
    },
    borrador,
  )
}

/** Todo lo escrito que cambia el PDF, esté guardado o no: guardar lo que ya se ve no lo vuelve viejo. */
export function claveVistaPrevia(borrador: BorradorMarca): string {
  const completo = cuerpo(borrador)
  return JSON.stringify([vistaPreviaDe(borrador, null), ...CAMPOS_EMPRESA.map((campo) => completo[campo])])
}

/** Sección a la que pertenece un guardado rechazado, o null si pudo ser por otro campo. */
export function seccionDelError(error: unknown, cambios: OrganizacionUpdate): "hoja" | "tipografia" | null {
  if (!(error instanceof ApiError)) {
    return null
  }
  const campos = Object.keys(cambios)
  const otros = campos.filter((campo) => campo !== "documentos_tipografia" && !campo.startsWith("hoja_"))
  // 409: falta una migración, y la otra posible es la de estos dos campos. 422: un valor rechazado, de cualquiera.
  const deOtro =
    error.status === 409
      ? otros.some((campo) => campo === "ruc" || campo === "descripcion_negocio")
      : error.status !== 422 || otros.length > 0
  if (deOtro || otros.length === campos.length) {
    return null
  }
  return campos.some((campo) => campo.startsWith("hoja_")) ? "hoja" : "tipografia"
}

/** El texto del servidor; si no hubo respuesta (sin conexión), uno propio en vez del mensaje del navegador. */
export function mensajeDe(error: unknown, respaldo: string): string {
  return error instanceof ApiError ? error.message : respaldo
}

const MARCA_NOMBRE_KEY = "prometio-marca-nombre"

/** La pantalla de login muestra este nombre antes de tener sesión. */
export function recordarNombre(nombre: string) {
  try {
    window.localStorage.setItem(MARCA_NOMBRE_KEY, nombre)
  } catch {
    // almacenamiento no disponible: se ignora
  }
}
