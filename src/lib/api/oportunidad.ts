/**
 * Fachada del pipeline de Oportunidad. Apunta al backend real (GET/PATCH /oportunidades).
 */
import type { CambioEtapa } from "@/types/historial-etapas"
import { listEmpresas } from "@/lib/api/empresa"
import { listPerfiles } from "@/lib/api/perfiles"
import { ApiError, apiFetch, SIN_DETALLE } from "@/lib/api-client"
import { formatDateOnly } from "@/lib/datetime-local"
import { esCierre } from "@/lib/etapa-tono"
import { puedeVerEquipo, scopeEfectivo } from "@/lib/pipeline-acceso"
import { diaEmpresa } from "@/lib/regional"
import type { EtapaPipelineCodigo } from "@/types/etapa-pipeline"
import type {
  LeadScoreDesglose,
  Oportunidad,
  OportunidadCreate,
  OportunidadKanban,
  OportunidadUpdate,
  PipelineScope,
} from "@/types/oportunidad"
import type { Perfil } from "@/types/perfil"
import type { VentaAbierta } from "@/types/actividad"

export {
  esPerfilElegibleEjecutivo,
  esSoloLoPropio,
  puedeVerDesgloseCotizacion,
  puedeVerEquipo,
  puedeVerModuloVentas,
  scopeEfectivo,
} from "../pipeline-acceso"

export class OportunidadNotFoundError extends Error {
  constructor() {
    super("No encontramos esta oportunidad.")
    this.name = "OportunidadNotFoundError"
  }
}

export class OportunidadFueraDeAlcanceError extends Error {
  constructor(mensaje = "No tienes acceso a esta oportunidad.") {
    super(mensaje)
    this.name = "OportunidadFueraDeAlcanceError"
  }
}

/** Se llena con las oportunidades que van llegando: ver `normalizar`. */
const nombresContacto = new Map<string, string>()
const nombresEmpresa = new Map<string, string>()
const nombresEjecutivo = new Map<string, string>()

const DESGLOSE_VACIO: LeadScoreDesglose = {
  frescura: 0,
  seguimiento: 0,
  primera_respuesta: null,
  tamano_deal: 0,
  fit_empresa: 0,
}

/** Toda oportunidad recibida pasa por aquí: también anota el nombre de su contacto. */
function normalizar(row: Oportunidad): Oportunidad {
  if (row.contacto_nombre) {
    nombresContacto.set(row.contacto_id, row.contacto_nombre)
  }
  return {
    ...row,
    nombre: row.nombre ?? null,
    servicios_ids: row.servicios_ids ?? [],
    categoria_interes_id: row.categoria_interes_id ?? null,
    categoria_interes_nombre: row.categoria_interes_nombre ?? null,
    activo: row.activo !== false,
    lead_score: row.lead_score ?? 0,
    lead_score_desglose: row.lead_score_desglose ?? DESGLOSE_VACIO,
    propiedades_custom: row.propiedades_custom ?? {},
  }
}

function mapearError(error: unknown): never {
  if (error instanceof ApiError && error.status === 404) {
    throw new OportunidadNotFoundError()
  }
  if (error instanceof ApiError && error.status === 403) {
    const sinTexto = !error.message.trim() || error.message === SIN_DETALLE
    throw new OportunidadFueraDeAlcanceError(sinTexto ? undefined : error.message)
  }
  throw error
}

/** Nombres de empresas y ejecutivos. Los de los contactos vienen en cada oportunidad. */
export async function refrescarEtiquetasOportunidad() {
  const [empresas, perfiles] = await Promise.all([
    listEmpresas({ incluir_inactivos: true }),
    listPerfiles(),
  ])
  nombresEmpresa.clear()
  nombresEjecutivo.clear()
  for (const row of empresas) {
    nombresEmpresa.set(row.id, row.nombre)
  }
  for (const row of perfiles) {
    nombresEjecutivo.set(row.id, row.nombre_completo)
  }
}

function toKanban(item: Oportunidad, perfil: Perfil): OportunidadKanban {
  const row = normalizar(item)
  return {
    ...row,
    contacto: {
      id: row.contacto_id,
      nombre_completo: etiquetaContacto(row.contacto_id),
    },
    empresa: row.empresa_id
      ? { id: row.empresa_id, nombre: nombresEmpresa.get(row.empresa_id) ?? "Empresa" }
      : null,
    ejecutivo: {
      id: row.ejecutivo_id,
      nombre_completo:
        row.ejecutivo_id === perfil.id
          ? perfil.nombre_completo
          : (nombresEjecutivo.get(row.ejecutivo_id) ?? "Ejecutivo"),
    },
  }
}

export function etiquetaContacto(id: string): string {
  return nombresContacto.get(id) ?? "Contacto"
}

export function etiquetaEmpresa(id: string | null): string {
  if (!id) {
    return "—"
  }
  return nombresEmpresa.get(id) ?? id
}

/** La empresa o, si se le vende a una persona, su nombre. */
export function etiquetaCliente(op: Pick<Oportunidad, "contacto_id" | "empresa_id">): string {
  return op.empresa_id ? etiquetaEmpresa(op.empresa_id) : etiquetaContacto(op.contacto_id)
}

/** Título y segunda línea de una oportunidad en una lista. Sin empresa, el nombre de la persona va una sola vez. */
export function lineasOportunidad(
  op: Pick<Oportunidad, "nombre" | "contacto_id" | "empresa_id">,
): { titulo: string; detalle: string | null } {
  if (op.nombre) {
    return { titulo: op.nombre, detalle: etiquetaCliente(op) }
  }
  return { titulo: etiquetaContacto(op.contacto_id), detalle: op.empresa_id ? etiquetaEmpresa(op.empresa_id) : null }
}

export function etiquetaEjecutivo(id: string, perfil: Perfil): string {
  if (id === perfil.id) {
    return perfil.nombre_completo
  }
  return nombresEjecutivo.get(id) ?? "Ejecutivo"
}

export type ListOportunidadesQuery = {
  perfil: Perfil
  scope?: PipelineScope
  servicio_id?: string | null
  /**
   * Categoría del servicio filtrado. La oportunidad se clasifica por categoría de interés al crearla (el servicio
   * concreto se elige al cotizar), así que también coincide si su categoría de interés es la del servicio.
   */
  servicio_categoria_id?: string | null
}

/** Lista cruda, incluye inactivas. Para etiquetar cotizaciones u otras entidades ligadas. */
export async function listOportunidadesLookup(): Promise<Oportunidad[]> {
  const [rows] = await Promise.all([
    apiFetch<Oportunidad[]>("/oportunidades?incluir_inactivas=true"),
    refrescarEtiquetasOportunidad(),
  ])
  return rows.map(normalizar)
}

export async function listOportunidades(query: ListOportunidadesQuery): Promise<OportunidadKanban[]> {
  try {
    const [rows] = await Promise.all([
      apiFetch<Oportunidad[]>("/oportunidades"),
      refrescarEtiquetasOportunidad(),
    ])
    const scope = scopeEfectivo(query.perfil, query.scope)
    return rows
      .map(normalizar)
      .filter((item) => item.activo)
      .filter((item) => (scope === "mio" ? item.ejecutivo_id === query.perfil.id : true))
      .filter((item) => {
        if (!query.servicio_id) {
          return true
        }
        return (
          item.servicios_ids.includes(query.servicio_id) ||
          (query.servicio_categoria_id != null && item.categoria_interes_id === query.servicio_categoria_id)
        )
      })
      .map((item) => toKanban(item, query.perfil))
  } catch (error) {
    mapearError(error)
  }
}

/** Las ventas abiertas de una persona que puede ver quien pregunta (un vendedor, solo las suyas). */
export async function listVentasAbiertas(contactoId: string): Promise<VentaAbierta[]> {
  const ventas = (await apiFetch<Oportunidad[]>(`/oportunidades?${new URLSearchParams({ contacto_id: contactoId })}`)).filter(
    // Un servidor anterior no conoce el filtro y las devuelve todas.
    (op) => op.contacto_id === contactoId && op.activo !== false && !esCierre(op.etapa),
  )
  // Sin nombre, o con uno repetido, se distinguen por el día en que se crearon.
  return ventas.map((op) => {
    const unico = op.nombre && ventas.filter((otra) => otra.nombre === op.nombre).length === 1
    const nombre = op.nombre || op.categoria_interes_nombre || "sin nombre"
    return {
      id: op.id,
      ejecutivo_id: op.ejecutivo_id,
      nombre: unico ? nombre : `${nombre}, del ${formatDateOnly(diaEmpresa(op.created_at))}`,
    }
  })
}

export async function createOportunidad(input: OportunidadCreate): Promise<Oportunidad> {
  const servicios = input.servicios_ids?.filter(Boolean) ?? []
  const row = await apiFetch<Oportunidad>("/oportunidades", {
    method: "POST",
    body: JSON.stringify({
      nombre: input.nombre?.trim() ? input.nombre.trim() : null,
      contacto_id: input.contacto_id,
      empresa_id: input.empresa_id,
      valor_referencial: input.valor_referencial ?? null,
      servicios_ids: servicios.length > 0 ? servicios : null,
      categoria_interes_id: input.categoria_interes_id ?? null,
    }),
  })
  return normalizar(row)
}

export async function updateOportunidad(
  id: string,
  input: OportunidadUpdate,
  perfil: Perfil,
): Promise<OportunidadKanban> {
  const body: Record<string, unknown> = {}
  if (input.nombre !== undefined) {
    body.nombre = input.nombre?.trim() ? input.nombre.trim() : null
  }
  if (input.contacto_id !== undefined) {
    body.contacto_id = input.contacto_id
  }
  if (input.empresa_id !== undefined) {
    body.empresa_id = input.empresa_id
  }
  if (input.valor_referencial !== undefined) {
    body.valor_referencial = input.valor_referencial
  }
  if (input.servicios_ids !== undefined) {
    body.servicios_ids = input.servicios_ids
  }
  if (input.categoria_interes_id !== undefined) {
    body.categoria_interes_id = input.categoria_interes_id
  }
  if (input.probabilidad_cierre !== undefined) {
    body.probabilidad_cierre = input.probabilidad_cierre
  }
  if (input.propiedades_custom !== undefined) {
    body.propiedades_custom = input.propiedades_custom
  }
  try {
    const row = await apiFetch<Oportunidad>(`/oportunidades/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    })
    await refrescarEtiquetasOportunidad()
    return toKanban(normalizar(row), perfil)
  } catch (error) {
    mapearError(error)
  }
}

export async function getOportunidad(id: string, perfil: Perfil): Promise<OportunidadKanban> {
  try {
    const [row] = await Promise.all([
      apiFetch<Oportunidad>(`/oportunidades/${id}`),
      refrescarEtiquetasOportunidad(),
    ])
    return toKanban(normalizar(row), perfil)
  } catch (error) {
    mapearError(error)
  }
}

/** Datos que se completan en el mismo cambio de etapa: o queda todo, o nada. */
export type CambiosAlMover = Pick<
  OportunidadUpdate,
  "valor_referencial" | "categoria_interes_id" | "propiedades_custom"
> & {
  /** Administrativo o supervisor: por qué avanza aunque falte algo. */
  motivo_excepcion?: string
}

export type MoverOportunidadInput = CambiosAlMover & {
  perfil: Perfil
  id: string
  etapa: EtapaPipelineCodigo
  causa_perdida_principal_id?: string
  causa_perdida_secundaria_id?: string
  competidor_mencionado?: string | null
}

export async function moverOportunidad({ perfil, id, ...input }: MoverOportunidadInput): Promise<OportunidadKanban> {
  const { valor_referencial, categoria_interes_id, propiedades_custom, motivo_excepcion } = input
  // JSON.stringify quita lo que no se definió: un servidor anterior rechaza claves que no conoce.
  const body: Record<string, unknown> = {
    etapa: input.etapa,
    valor_referencial,
    categoria_interes_id,
    propiedades_custom,
    motivo_excepcion,
  }
  if (input.etapa === "cierre_perdido") {
    body.causa_perdida_principal_id = input.causa_perdida_principal_id ?? null
    const secundaria = input.causa_perdida_secundaria_id?.trim() ?? ""
    body.causa_perdida_secundaria_id = secundaria === "" ? null : secundaria
    if (input.competidor_mencionado) {
      body.competidor_mencionado = input.competidor_mencionado
    }
  }
  try {
    const row = await apiFetch<Oportunidad>(`/oportunidades/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    })
    // Ya se movió: si fallan los nombres, no se dice que falló el cambio.
    await refrescarEtiquetasOportunidad().catch(() => {})
    return toKanban(normalizar(row), perfil)
  } catch (error) {
    mapearError(error)
  }
}

/** La venta ganada es de un pago único: deja de esperar un contrato. */
export async function marcarSinContrato(id: string, perfil: Perfil): Promise<OportunidadKanban> {
  try {
    const row = await apiFetch<Oportunidad>(`/oportunidades/${id}/sin-contrato`, { method: "POST" })
    await refrescarEtiquetasOportunidad().catch(() => {})
    return toKanban(normalizar(row), perfil)
  } catch (error) {
    mapearError(error)
  }
}

export type ReasignarOportunidadInput = {
  perfil: Perfil
  id: string
  nuevo_ejecutivo_id: string
}

export async function desactivarOportunidad(id: string, perfil: Perfil): Promise<OportunidadKanban> {
  try {
    const row = await apiFetch<Oportunidad>(`/oportunidades/${id}/desactivar`, { method: "POST" })
    await refrescarEtiquetasOportunidad()
    return toKanban(normalizar(row), perfil)
  } catch (error) {
    mapearError(error)
  }
}

export async function reactivarOportunidad(id: string, perfil: Perfil): Promise<OportunidadKanban> {
  try {
    const row = await apiFetch<Oportunidad>(`/oportunidades/${id}/reactivar`, { method: "POST" })
    await refrescarEtiquetasOportunidad()
    return toKanban(normalizar(row), perfil)
  } catch (error) {
    mapearError(error)
  }
}

export async function reasignarOportunidad(input: ReasignarOportunidadInput): Promise<OportunidadKanban> {
  if (!puedeVerEquipo(input.perfil)) {
    throw new Error("solo administrativo o ventas-supervisor puede reasignar")
  }
  try {
    const row = await apiFetch<Oportunidad>(`/oportunidades/${input.id}/reasignar`, {
      method: "POST",
      body: JSON.stringify({ nuevo_ejecutivo_id: input.nuevo_ejecutivo_id }),
    })
    await refrescarEtiquetasOportunidad()
    return toKanban(normalizar(row), input.perfil)
  } catch (error) {
    mapearError(error)
  }
}

/** Recorrido por etapas, del más viejo al actual. Puede venir vacío. */
export function listHistorialEtapas(oportunidadId: string): Promise<CambioEtapa[]> {
  return apiFetch(`/oportunidades/${oportunidadId}/historial-etapas`)
}
