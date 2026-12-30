import { formatDateOnly } from "@/lib/datetime-local"
import { compareTextoLocale, normalizarParaBusqueda } from "@/lib/lista-filtros"
import { diaEmpresa, hoyEmpresa, sumarDias } from "@/lib/regional"

// Lo que comparten las listas de Contactos y Empresas: quién ingresó cada fila y cuándo, orden y agenda por letra.

export type Opcion = { value: string; label: string }

/** Valor de un filtro para los que no tienen ese dato. */
export const NINGUNA = "ninguna"

export const ORDENES = [
  { value: "recientes", label: "Más recientes" },
  { value: "antiguos", label: "Más antiguos" },
  { value: "nombre", label: "Nombre A–Z" },
  { value: "nombre_desc", label: "Nombre Z–A" },
] as const
export type OrdenLista = (typeof ORDENES)[number]["value"]

export const FECHAS = [
  { value: "hoy", label: "Hoy" },
  { value: "7d", label: "Últimos 7 días" },
  { value: "mes", label: "Este mes" },
  { value: "rango", label: "Elegir fechas" },
] as const
export type FechaIngreso = (typeof FECHAS)[number]["value"]

export type FiltroPorFecha = {
  fecha: FechaIngreso | null
  /** `AAAA-MM-DD`; solo cuentan con `fecha: "rango"`. */
  desde: string
  hasta: string
}

/** El valor de la dirección si es uno de los permitidos. */
export const una = <T extends string>(valores: readonly T[], valor: string | null): T | null =>
  valores.find((v) => v === valor) ?? null
const dia = (valor: string | null) => (valor && /^\d{4}-\d{2}-\d{2}$/.test(valor) ? valor : "")

export const ordenDesdeUrl = (params: URLSearchParams): OrdenLista =>
  una(ORDENES.map((o) => o.value), params.get("orden")) ?? "recientes"

export const fechaDesdeUrl = (params: URLSearchParams): FiltroPorFecha => ({
  fecha: una(FECHAS.map((f) => f.value), params.get("fecha")),
  desde: dia(params.get("desde")),
  hasta: dia(params.get("hasta")),
})

/** Arma la dirección con los pares que tienen valor. */
export function paramsDe(pares: [string, string | null][]): URLSearchParams {
  return new URLSearchParams(pares.filter((par): par is [string, string] => Boolean(par[1])))
}

/** «Desde» y «hasta» solo van con «Elegir fechas». */
export const fechaAUrl = (f: FiltroPorFecha): [string, string | null][] => [
  ["fecha", f.fecha],
  ["desde", f.fecha === "rango" ? f.desde : null],
  ["hasta", f.fecha === "rango" ? f.hasta : null],
]

/** Un rango sin fechas no filtra. */
export const filtraPorFecha = (f: FiltroPorFecha): boolean =>
  f.fecha === "rango" ? Boolean(f.desde || f.hasta) : f.fecha !== null

function rangoDeFecha(f: FiltroPorFecha): { desde: string; hasta: string } | null {
  const hoy = hoyEmpresa()
  switch (f.fecha) {
    case "hoy":
      return { desde: hoy, hasta: hoy }
    case "7d":
      return { desde: sumarDias(hoy, -6), hasta: hoy }
    case "mes":
      return { desde: `${hoy.slice(0, 7)}-01`, hasta: hoy }
    case "rango":
      return f.desde || f.hasta ? { desde: f.desde || "0000-01-01", hasta: f.hasta || "9999-12-31" } : null
    default:
      return null
  }
}

/** Devuelve la prueba «entró en esas fechas», por el día de la empresa. */
export function enFecha(f: FiltroPorFecha): (createdAt: string) => boolean {
  const rango = rangoDeFecha(f)
  return (createdAt) => {
    if (!rango) return true
    if (Number.isNaN(Date.parse(createdAt))) return false
    const ingreso = diaEmpresa(createdAt)
    return ingreso >= rango.desde && ingreso <= rango.hasta
  }
}

export const ORIGENES = [
  { value: "manual", label: "A mano" },
  { value: "formulario_web", label: "Formulario web" },
  { value: "bandeja", label: "Bandeja" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "anuncios", label: "Anuncios" },
  { value: "otro", label: "Otro o sin registro" },
] as const
export type Origen = (typeof ORIGENES)[number]["value"]

export type Ingreso = {
  fuente: string | null
  creado_por?: string | null
  creado_por_nombre?: string | null
}

export function origenDe(ingreso: Pick<Ingreso, "fuente">): Origen {
  const fuente = ingreso.fuente ?? ""
  if (fuente === "prospeccion_linkedin") {
    return "linkedin"
  }
  if (fuente.endsWith("_ads")) {
    return "anuncios"
  }
  return fuente === "manual" || fuente === "formulario_web" || fuente === "bandeja" ? fuente : "otro"
}

/** Quién lo ingresó; si llegó solo, por dónde. */
export function ingresadoPor(ingreso: Ingreso): string {
  if (ingreso.creado_por) {
    return ingreso.creado_por_nombre || "Alguien del equipo"
  }
  const origen = origenDe(ingreso)
  return origen === "formulario_web" ? "Formulario web" : origen === "anuncios" ? "Anuncios" : "Sin registro"
}

/** Lo mismo como frase, para la ficha. `femenino` para las empresas. */
export function fraseIngreso(ingreso: Ingreso & { created_at: string }, femenino = false): string {
  const fecha = fechaIngreso(ingreso)
  const quien = ingresadoPor(ingreso)
  if (ingreso.creado_por) {
    return `${femenino ? "Ingresada" : "Ingresado"} por ${quien} · ${fecha}`
  }
  return quien === "Sin registro"
    ? `Ingresó el ${fecha} · Sin registro de quién ${femenino ? "la" : "lo"} ingresó`
    : `Ingresó por ${quien} · ${fecha}`
}

/** El día en que entró, en la hora de la empresa. */
export function fechaIngreso({ created_at }: { created_at: string }): string {
  return Number.isNaN(Date.parse(created_at)) ? "—" : formatDateOnly(diaEmpresa(created_at))
}

/** Las personas que ingresaron alguna de estas filas, por nombre. */
export function personasDe(ingresos: Ingreso[]): Opcion[] {
  const nombres = new Map<string, string>()
  for (const ingreso of ingresos) {
    if (ingreso.creado_por) {
      nombres.set(ingreso.creado_por, ingresadoPor(ingreso))
    }
  }
  return [...nombres]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => compareTextoLocale(a.label, b.label))
}

/** Lo elegido siempre está entre las opciones, aunque ninguna fila cargada lo tenga: el campo no queda en blanco. */
export function conElegida(opciones: Opcion[], valor: string, label: string): Opcion[] {
  const falta = valor && valor !== NINGUNA && !opciones.some((o) => o.value === valor)
  return falta ? [...opciones, { value: valor, label }] : opciones
}

export function ordenarPor<T extends { created_at: string }>(filas: T[], orden: OrdenLista, nombre: (fila: T) => string): T[] {
  const porNombre = (a: T, b: T) => compareTextoLocale(nombre(a), nombre(b))
  const porFecha = (a: T, b: T) => Date.parse(a.created_at) - Date.parse(b.created_at)
  const comparar = {
    nombre: porNombre,
    nombre_desc: (a: T, b: T) => porNombre(b, a),
    antiguos: (a: T, b: T) => porFecha(a, b) || porNombre(a, b),
    recientes: (a: T, b: T) => porFecha(b, a) || porNombre(a, b),
  }[orden]
  return [...filas].sort(comparar)
}

/** Agenda: por letra inicial, de la A a la Z; lo que no empieza con una letra de la A a la Z va al final, en «#». */
export function agruparPorInicial<T extends { created_at: string }>(
  items: T[],
  nombre: (item: T) => string,
): { letra: string; filas: T[] }[] {
  const grupos = new Map<string, T[]>()
  for (const item of ordenarPor(items, "nombre", nombre)) {
    const inicial = normalizarParaBusqueda(nombre(item).trim()).charAt(0).toUpperCase()
    const letra = /^[A-Z]$/.test(inicial) ? inicial : "#"
    const filas = grupos.get(letra)
    if (filas) filas.push(item)
    else grupos.set(letra, [item])
  }
  return [...grupos]
    .map(([letra, filas]) => ({ letra, filas }))
    .sort((a, b) => (a.letra === "#" ? 1 : b.letra === "#" ? -1 : a.letra < b.letra ? -1 : 1))
}
