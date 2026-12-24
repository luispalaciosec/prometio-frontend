import { ApiError } from "@/lib/api-client"
import type {
  ModoHoja,
  Organizacion,
  OrganizacionUpdate,
  TipografiaDocumentos,
  VistaPreviaMarcaInput,
} from "@/types/organizacion"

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
export type CampoMargen = "margenSuperior" | "margenInferior"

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

/** Solo lo que cambió: un backend sin una migración no conoce sus columnas y rechazaría todo el guardado. */
export function cambiosDe(borrador: BorradorMarca, org: Organizacion | null): OrganizacionUpdate {
  const guardado = cuerpo(borradorDe(org))
  const cambios = Object.fromEntries(
    Object.entries(cuerpo(borrador)).filter(([campo, valor]) => valor !== guardado[campo as keyof OrganizacionUpdate]),
  ) as OrganizacionUpdate
  return sinMargenesOcultos(cambios, borrador)
}

/** Llegó otra fila del servidor (logo, hoja): lo que la persona no tocó se actualiza y lo que editó se conserva. */
export function conservarEdiciones(
  borrador: BorradorMarca,
  anterior: Organizacion | null,
  nueva: Organizacion,
): BorradorMarca {
  const base = borradorDe(anterior)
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

export function errorColor(borrador: BorradorMarca, campos: CampoColor[]): string | null {
  const malo = campos.find((campo) => borrador[campo] && !HEX.test(borrador[campo]))
  return malo ? `El color ${malo} debe ser un hex #RRGGBB.` : null
}

/** Primer problema de la hoja elegida, con el campo que lo arregla. */
export function problemaHoja(
  borrador: BorradorMarca,
  tieneHoja: boolean,
): { campo: "archivo" | CampoMargen; mensaje: string } | null {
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

export function vistaPreviaDe(borrador: BorradorMarca): VistaPreviaMarcaInput {
  const completo = cuerpo(borrador)
  return sinMargenesOcultos(
    {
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

/** El texto del servidor; si no hubo respuesta (sin conexión), uno propio en vez del mensaje del navegador. */
export function mensajeDe(error: unknown, respaldo: string): string {
  return error instanceof ApiError ? error.message : respaldo
}
