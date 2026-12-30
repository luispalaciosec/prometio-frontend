import { coincideTexto, compareTextoLocale } from "@/lib/lista-filtros"
import {
  agruparPorInicial,
  enFecha,
  fechaAUrl,
  fechaDesdeUrl,
  filtraPorFecha,
  ingresadoPor,
  NINGUNA,
  ORDENES,
  ordenarPor,
  ordenDesdeUrl,
  paramsDe,
  personasDe,
  una,
  type FiltroPorFecha,
  type Ingreso,
  type Opcion,
  type OrdenLista,
} from "@/lib/lista-ingresos"
import type { Contacto } from "@/types/contacto"
import { puedeEnriquecer, type Empresa } from "@/types/empresa"

// Filtros, orden y agenda de la pantalla de Empresas. Las listas llegan enteras: todo se resuelve aquí.

export const ORDENES_EMPRESAS: Opcion[] = ORDENES.map((o) =>
  o.value === "antiguos" ? { ...o, label: "Más antiguas" } : o,
)

export const CON_CONTACTOS = [
  { value: "con", label: "Con contactos" },
  { value: "sin", label: "Sin contactos" },
] as const

export const ENRIQUECIDA = [
  { value: "si", label: "Sí" },
  { value: "no", label: "No" },
] as const

/** Las que no ingresó una persona: valor del filtro → lo que muestra la columna «Ingresado por». */
const SIN_PERSONA = { formulario: "Formulario web", anuncios: "Anuncios", sin_registro: "Sin registro" }

export type FiltrosEmpresas = FiltroPorFecha & {
  q: string
  /** El sector tal cual, `NINGUNA` o vacío (todos). */
  sector: string
  /** Id de quien la ingresó, una clave de `SIN_PERSONA` o vacío (todas). */
  persona: string
  contactos: (typeof CON_CONTACTOS)[number]["value"] | null
  enriquecida: (typeof ENRIQUECIDA)[number]["value"] | null
  conTelefono: boolean
  inactivas: boolean
  orden: OrdenLista
}

export const SIN_FILTROS: FiltrosEmpresas = {
  q: "", sector: "", persona: "", contactos: null, enriquecida: null, fecha: null, desde: "", hasta: "",
  conTelefono: false, inactivas: false, orden: "recientes",
}

export function filtrosDesdeUrl(params: URLSearchParams): FiltrosEmpresas {
  return {
    q: params.get("q") ?? "",
    sector: params.get("sector") ?? "",
    // «ninguna» es de Contactos: aquí esa opción no existe y el campo quedaría en blanco.
    persona: params.get("persona") === NINGUNA ? "" : (params.get("persona") ?? ""),
    contactos: una(CON_CONTACTOS.map((o) => o.value), params.get("contactos")),
    enriquecida: una(ENRIQUECIDA.map((o) => o.value), params.get("enriquecida")),
    ...fechaDesdeUrl(params),
    conTelefono: params.get("telefono") === "1",
    inactivas: params.get("inactivas") === "1",
    orden: ordenDesdeUrl(params),
  }
}

export function filtrosAUrl(f: FiltrosEmpresas): URLSearchParams {
  return paramsDe([
    ["q", f.q.trim()],
    ["sector", f.sector],
    ["persona", f.persona],
    ["contactos", f.contactos],
    ["enriquecida", f.enriquecida],
    ...fechaAUrl(f),
    ["telefono", f.conTelefono ? "1" : null],
    ["inactivas", f.inactivas ? "1" : null],
    ["orden", f.orden === SIN_FILTROS.orden ? null : f.orden],
  ])
}

/** Cuántos filtros hay puestos, sin contar la búsqueda ni el orden. */
export function cuantosFiltros(f: FiltrosEmpresas): number {
  return [f.sector, f.persona, f.contactos, f.enriquecida, filtraPorFecha(f), f.conTelefono, f.inactivas].filter(Boolean)
    .length
}

export const ingresoDe = (empresa: Empresa): Ingreso & { created_at: string } => ({
  fuente: empresa.origen ?? null,
  creado_por: empresa.creado_por,
  creado_por_nombre: empresa.creado_por_nombre,
  created_at: empresa.created_at,
})

const sectorDe = (empresa: Empresa) => empresa.sector?.trim() ?? ""

/** Los sectores que hay en los datos, en orden. */
export function sectoresDe(empresas: Empresa[]): Opcion[] {
  return [...new Set(empresas.map(sectorDe))]
    .filter(Boolean)
    .sort(compareTextoLocale)
    .map((sector) => ({ value: sector, label: sector }))
}

/** Personas, más las formas de llegar sin persona. «Anuncios» solo sale si alguna llegó así o está elegido. */
export function opcionesIngreso(empresas: Empresa[], elegida: string): Opcion[] {
  const ingresos = empresas.map(ingresoDe)
  const conAnuncios = elegida === "anuncios" || ingresos.some((i) => ingresadoPor(i) === SIN_PERSONA.anuncios)
  return [
    ...personasDe(ingresos),
    ...Object.entries(SIN_PERSONA)
      .filter(([value]) => value !== "anuncios" || conAnuncios)
      .map(([value, label]) => ({ value, label })),
  ]
}

function coincideIngreso(empresa: Empresa, persona: string): boolean {
  if (Object.hasOwn(SIN_PERSONA, persona)) {
    return !empresa.creado_por && ingresadoPor(ingresoDe(empresa)) === SIN_PERSONA[persona as keyof typeof SIN_PERSONA]
  }
  return empresa.creado_por === persona
}

/** Los contactos activos de cada empresa, por nombre. */
export type ContactosPorEmpresa = Map<string, Contacto[]>

export function agruparPorEmpresa(contactos: Contacto[]): ContactosPorEmpresa {
  const porEmpresa: ContactosPorEmpresa = new Map()
  for (const contacto of ordenarPor(contactos, "nombre", (c) => c.nombre_completo)) {
    if (!contacto.empresa_id || !contacto.activo) continue
    const filas = porEmpresa.get(contacto.empresa_id)
    if (filas) filas.push(contacto)
    else porEmpresa.set(contacto.empresa_id, [contacto])
  }
  return porEmpresa
}

export const conTelefono = (contactos: Contacto[] = []): Contacto[] => contactos.filter((c) => c.telefono_movil?.trim())

/** Si para saber qué empresas cumplen hacen falta los contactos. */
export const dependeDeContactos = (f: FiltrosEmpresas): boolean => f.contactos !== null || f.conTelefono

/** `null` si un filtro necesita los contactos y todavía no están: mejor nada que un resultado falso. */
export function filtrarEmpresas(
  empresas: Empresa[],
  f: FiltrosEmpresas,
  contactos: ContactosPorEmpresa | null,
): Empresa[] | null {
  if (!contactos && dependeDeContactos(f)) {
    return null
  }
  const entro = enFecha(f)
  return empresas.filter((e) => {
    if (f.sector && sectorDe(e) !== (f.sector === NINGUNA ? "" : f.sector)) return false
    if (f.persona && !coincideIngreso(e, f.persona)) return false
    if (f.contactos && Boolean(contactos?.get(e.id)?.length) !== (f.contactos === "con")) return false
    if (f.conTelefono && conTelefono(contactos?.get(e.id)).length === 0) return false
    if (f.enriquecida && puedeEnriquecer(e) !== (f.enriquecida === "no")) return false
    return entro(e.created_at) && coincideTexto(f.q, e.nombre, e.web, e.ruc)
  })
}

const nombreDe = (e: Empresa) => e.nombre

export const ordenarEmpresas = (empresas: Empresa[], orden: OrdenLista): Empresa[] =>
  ordenarPor(empresas, orden, nombreDe)

export const agendaDeEmpresas = (empresas: Empresa[]) => agruparPorInicial(empresas, nombreDe)
