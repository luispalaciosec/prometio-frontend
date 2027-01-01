/**
 * Fachada de catálogos y panel de Configuración. Apunta al backend real.
 */
import { ApiError, apiFetch } from "@/lib/api-client"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import type { CausaPerdida } from "@/types/causa-perdida"
import type { ContificoProductoPilar } from "@/types/contifico-producto-pilar"
import type { ClienteMedios, ClienteMediosCreate } from "@/types/cliente-medios"
import type { ConfiguracionGeneral, ParametrosGeneralesUpdate } from "@/types/configuracion-general"
import type { EtapaPipeline, MetodoVenta } from "@/types/etapa-pipeline"
import type { Servicio } from "@/types/servicio"
import type { TarifaInterna } from "@/types/tarifa-interna"
import type { TipoDocumento } from "@/types/tipo-documento"

export { MOCK_ORGANIZACION_ID } from "./mock-config"

export type HistorialPrecioContifico = {
  fecha_emision: string
  cliente: string | null
  cantidad: number
  precio: number
}

export type HistorialPreciosResponse = {
  cuenta_verificada: boolean
  resultados: HistorialPrecioContifico[]
}

/** Solo las activas; con `archivadas`, también las quitadas, para nombrar lo antiguo. */
export function listEtapasPipeline({ archivadas }: { archivadas?: boolean } = {}): Promise<EtapaPipeline[]> {
  return apiFetch(`/config/etapas-pipeline${archivadas ? "?incluir_archivadas=true" : ""}`)
}

/** Lo que se puede cambiar de una etapa; se manda solo lo que cambió. */
export type EtapaPipelineCambios = Partial<
  Pick<
    EtapaPipeline,
    | "nombre"
    | "probabilidad_cierre_default_pct"
    | "umbral_alerta_horas"
    | "exige_proxima_actividad"
    | "max_dias_en_etapa"
    | "conversion_esperada_pct"
    | "meta_semanal"
    | "se_entra_cuando"
    | "se_avanza_cuando"
    | "se_pierde_cuando"
    | "quien_responde"
    | "nivel_proxima_actividad"
    | "nivel_datos"
    | "datos_obligatorios"
    | "tarea_activa"
    | "tarea_tipo"
    | "tarea_texto"
    | "tarea_plazo_horas"
    | "pasar_a_perfil_id"
  >
>

/** Escribir etapas es solo de administrativo; los 409 y 422 traen el motivo en `detail`. */
export function updateEtapaPipeline(id: string, cambios: EtapaPipelineCambios): Promise<EtapaPipeline> {
  return apiFetch(`/config/etapas-pipeline/${id}`, {
    method: "PATCH",
    body: JSON.stringify(cambios),
  })
}

export type EtapaPipelineAlta = {
  nombre: string
  probabilidad_cierre_default_pct: number
  /** 1 = la primera de las abiertas. */
  posicion: number
}

export function crearEtapaPipeline(alta: EtapaPipelineAlta): Promise<EtapaPipeline> {
  return apiFetch("/config/etapas-pipeline", { method: "POST", body: JSON.stringify(alta) })
}

/** Todas las abiertas, una vez cada una. Si no coinciden con las guardadas: 409. */
export function ordenarEtapasPipeline(codigos: string[]): Promise<EtapaPipeline[]> {
  return apiFetch("/config/etapas-pipeline/orden", { method: "PUT", body: JSON.stringify({ codigos }) })
}

/** `usada`: hay que elegir a qué etapa pasa, aunque hoy no tenga oportunidades (cuentan también las desactivadas). */
export type EtapaPipelineUso = { oportunidades: number; usada: boolean }

export function usoEtapaPipeline(id: string): Promise<EtapaPipelineUso> {
  return apiFetch(`/config/etapas-pipeline/${id}/uso`)
}

export function quitarEtapaPipeline(id: string, moverA: string | null): Promise<{ movidas: number }> {
  return apiFetch(`/config/etapas-pipeline/${id}/quitar`, {
    method: "POST",
    body: JSON.stringify({ mover_a: moverA }),
  })
}

/** Los juegos de etapas con los que se puede empezar. Solo administrativo. */
export function listMetodos(): Promise<MetodoVenta[]> {
  return apiFetch("/config/etapas-pipeline/metodos")
}

/** Reemplaza las etapas abiertas. 409 si la empresa ya tiene alguna oportunidad. */
export function aplicarMetodo(clave: MetodoVenta["clave"]): Promise<EtapaPipeline[]> {
  return apiFetch("/config/etapas-pipeline/metodo", {
    method: "POST",
    body: JSON.stringify({ metodo: clave }),
  })
}

export function listServicios(): Promise<Servicio[]> {
  return apiFetch("/servicios")
}

export async function getServicio(id: string): Promise<Servicio | null> {
  try {
    return await apiFetch(`/servicios/${id}`)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null
    }
    throw error
  }
}

function cuerpoServicio(
  input: Omit<Servicio, "id" | "created_at"> & { id?: string; created_at?: string },
  mode: "create" | "update",
) {
  const estimacion = input.estimacion_interna_por_rol
  const body: Record<string, unknown> = {
    nombre: input.nombre,
    descripcion: input.descripcion ?? null,
    categoria_id: input.categoria_id ?? null,
    modelo_cobro: input.modelo_cobro,
    tiene_fases: input.tiene_fases,
    precio_base_cliente: input.precio_base_cliente ?? null,
    estimacion_interna_por_rol:
      estimacion && Object.keys(estimacion).length > 0 ? estimacion : null,
    fases: input.fases ?? null,
    config_fee: input.config_fee ?? null,
    margen_default_pct: input.margen_default_pct ?? null,
    comision_sugerida_min_pct: input.comision_sugerida_min_pct ?? null,
    comision_sugerida_max_pct: input.comision_sugerida_max_pct ?? null,
    tipos_documento_requeridos: input.tipos_documento_requeridos ?? null,
    requiere_documento_alcance: input.requiere_documento_alcance === true,
  }
  // Solo viajan cuando hay algo que decir: un backend sin la migración 0111 no conoce estas columnas.
  if (input.unidad !== undefined) {
    body.unidad = input.unidad
    body.unidad_plural = input.unidad_plural ?? null
  }
  if (mode === "create") {
    // Sin pilar se omite: la empresa que no los usa no lo manda, y si sí los usa el backend responde 422.
    if (input.pilar != null) {
      body.pilar = input.pilar
    }
  } else {
    body.pilar = input.pilar ?? null
    // El alta no lo acepta (se mapea una vez que el servicio existe).
    body.contifico_producto_id = input.contifico_producto_id ?? null
  }
  return body
}

export function upsertServicio(
  input: Omit<Servicio, "id" | "created_at"> & { id?: string; created_at?: string },
): Promise<Servicio> {
  if (input.id) {
    return apiFetch(`/servicios/${input.id}`, {
      method: "PATCH",
      body: JSON.stringify(cuerpoServicio(input, "update")),
    })
  }
  return apiFetch("/servicios", {
    method: "POST",
    body: JSON.stringify(cuerpoServicio(input, "create")),
  })
}

export function activarServicio(id: string): Promise<Servicio> {
  return apiFetch(`/servicios/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ estado: "activo" }),
  })
}

export function archivarServicio(id: string): Promise<Servicio> {
  return apiFetch(`/servicios/${id}/archivar`, { method: "POST" })
}

export function listHistorialPrecios(
  servicioId: string,
  meses = 6,
): Promise<HistorialPreciosResponse> {
  return apiFetch(`/servicios/${servicioId}/historial-precios?meses=${meses}`)
}

export type SugerenciaPrecioResponse = {
  muestras: number
  precio_sugerido_min: number | null
  precio_sugerido_max: number | null
  precio_promedio: number | null
  precio_catalogo: number | null
}

export function getSugerenciaPrecio(
  servicioId: string,
  meses = 12,
): Promise<SugerenciaPrecioResponse> {
  return apiFetch(`/servicios/${servicioId}/sugerencia-precio?meses=${meses}`)
}

export function listCausasPerdida(): Promise<CausaPerdida[]> {
  return apiFetch("/config/causas-perdida")
}

export function upsertCausaPerdida(
  input: Omit<CausaPerdida, "id"> & { id?: string },
): Promise<CausaPerdida> {
  // Sin `exige_intentos` (no cambió) la clave no viaja: un backend sin la 0114 la rechaza.
  const body = JSON.stringify({ nombre: input.nombre, exige_intentos: input.exige_intentos })
  if (input.id) {
    return apiFetch(`/config/causas-perdida/${input.id}`, { method: "PATCH", body })
  }
  return apiFetch("/config/causas-perdida", { method: "POST", body })
}

export function deleteCausaPerdida(id: string): Promise<void> {
  return apiFetch(`/config/causas-perdida/${id}`, { method: "DELETE" })
}

export function listCategoriasServicio(): Promise<CategoriaServicio[]> {
  return apiFetch("/config/categorias-servicio")
}

export function upsertCategoriaServicio(input: {
  id?: string
  nombre: string
  pilar: CategoriaServicio["pilar"]
  /** Ignorado en PATCH; solo POST legacy en mocks. */
  organizacion_id?: string
}): Promise<CategoriaServicio> {
  if (input.id) {
    const body: { nombre: string; pilar?: CategoriaServicio["pilar"] } = {
      nombre: input.nombre.trim(),
    }
    if (input.pilar != null) {
      body.pilar = input.pilar
    }
    return apiFetch(`/config/categorias-servicio/${input.id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    })
  }
  // Sin pilar se omite: lo exige el backend solo si la empresa usa pilares (422 «Elige un pilar»).
  const body: { nombre: string; pilar?: CategoriaServicio["pilar"] } = { nombre: input.nombre.trim() }
  if (input.pilar != null) {
    body.pilar = input.pilar
  }
  return apiFetch("/config/categorias-servicio", {
    method: "POST",
    body: JSON.stringify(body),
  })
}

export function deleteCategoriaServicio(id: string): Promise<void> {
  return apiFetch(`/config/categorias-servicio/${id}`, { method: "DELETE" })
}

export function listTarifasInternas(): Promise<TarifaInterna[]> {
  return apiFetch("/config/tarifas-internas")
}

function cuerpoTarifa(input: Pick<TarifaInterna, "nombre_rol" | "modelo" | "costo_hora" | "costo_mensual" | "costo_evento">) {
  const modelo = input.modelo
  return {
    nombre_rol: input.nombre_rol,
    modelo,
    costo_hora: modelo === "por_hora" ? input.costo_hora : null,
    costo_mensual: modelo === "por_sueldo" ? input.costo_mensual : null,
    costo_evento: modelo === "por_evento" ? input.costo_evento : null,
  }
}

export function upsertTarifaInterna(
  input: Omit<TarifaInterna, "id"> & { id?: string },
): Promise<TarifaInterna> {
  const body = cuerpoTarifa(input)
  if (input.id) {
    return apiFetch(`/config/tarifas-internas/${input.id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    })
  }
  return apiFetch("/config/tarifas-internas", {
    method: "POST",
    body: JSON.stringify(body),
  })
}

export function deleteTarifaInterna(id: string): Promise<void> {
  return apiFetch(`/config/tarifas-internas/${id}`, { method: "DELETE" })
}

export function listTiposDocumento(): Promise<TipoDocumento[]> {
  return apiFetch("/config/tipos-documento")
}

export function upsertTipoDocumento(
  input: Omit<TipoDocumento, "id"> & { id?: string },
): Promise<TipoDocumento> {
  const body = { nombre: input.nombre, plantilla_base: input.plantilla_base ?? null }
  if (input.id) {
    return apiFetch(`/config/tipos-documento/${input.id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    })
  }
  return apiFetch("/config/tipos-documento", {
    method: "POST",
    body: JSON.stringify(body),
  })
}

export function deleteTipoDocumento(id: string): Promise<void> {
  return apiFetch(`/config/tipos-documento/${id}`, { method: "DELETE" })
}

/** Sube o reemplaza la plantilla (PDF o DOCX, hasta 10 MB). Solo administrativo; 422 trae el motivo en `detail`. */
export function subirPlantillaTipoDocumento(id: string, file: File): Promise<TipoDocumento> {
  const body = new FormData()
  body.append("file", file)
  return apiFetch(`/config/tipos-documento/${id}/plantilla`, { method: "POST", body })
}

export async function getConfiguracionGeneral(): Promise<ConfiguracionGeneral | null> {
  try {
    return await apiFetch("/config/general")
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null
    }
    throw error
  }
}

type ConfiguracionGeneralWrite = {
  organizacion_id?: string
  tasa_impuesto_pct?: number
  margen_agencia_default_pct?: number
  comision_agencia_default_min_pct?: number
  comision_agencia_default_max_pct?: number
  umbral_descuento_aprobacion_pct?: number
  multiplicador_escalamiento_supervisor?: number
  horas_laborales_mes?: number
  aprobar_descuento_directo?: boolean
}

function cuerpoConfig(input: ConfiguracionGeneralWrite) {
  const body: Record<string, number | boolean> = {}
  if (input.tasa_impuesto_pct !== undefined) {
    body.tasa_impuesto_pct = input.tasa_impuesto_pct
  }
  if (input.margen_agencia_default_pct !== undefined) {
    body.margen_agencia_default_pct = input.margen_agencia_default_pct
  }
  if (input.comision_agencia_default_min_pct !== undefined) {
    body.comision_agencia_default_min_pct = input.comision_agencia_default_min_pct
  }
  if (input.comision_agencia_default_max_pct !== undefined) {
    body.comision_agencia_default_max_pct = input.comision_agencia_default_max_pct
  }
  if (input.umbral_descuento_aprobacion_pct !== undefined) {
    body.umbral_descuento_aprobacion_pct = input.umbral_descuento_aprobacion_pct
  }
  if (input.multiplicador_escalamiento_supervisor !== undefined) {
    body.multiplicador_escalamiento_supervisor = input.multiplicador_escalamiento_supervisor
  }
  if (input.horas_laborales_mes !== undefined) {
    body.horas_laborales_mes = input.horas_laborales_mes
  }
  if (input.aprobar_descuento_directo !== undefined) {
    body.aprobar_descuento_directo = input.aprobar_descuento_directo
  }
  return body
}

export function createConfiguracionGeneral(
  input: ConfiguracionGeneralWrite,
): Promise<ConfiguracionGeneral> {
  return apiFetch("/config/general", {
    method: "POST",
    body: JSON.stringify(cuerpoConfig(input)),
  })
}

export function updateConfiguracionGeneral(
  patch: Omit<ConfiguracionGeneralWrite, "organizacion_id">,
): Promise<ConfiguracionGeneral> {
  return apiFetch("/config/general", {
    method: "PATCH",
    body: JSON.stringify(cuerpoConfig(patch)),
  })
}

export function listClientesMedios(): Promise<ClienteMedios[]> {
  return apiFetch("/config/clientes-medios")
}

export function createClienteMedios(body: ClienteMediosCreate): Promise<ClienteMedios> {
  return apiFetch("/config/clientes-medios", {
    method: "POST",
    body: JSON.stringify(body),
  })
}

export function deleteClienteMedios(id: string): Promise<void> {
  return apiFetch(`/config/clientes-medios/${id}`, { method: "DELETE" })
}

/** PATCH parcial de `configuracion_general` con los parámetros que no son márgenes ni impuestos. */
export function updateParametrosGenerales(
  patch: ParametrosGeneralesUpdate,
  signal?: AbortSignal,
): Promise<ConfiguracionGeneral> {
  return apiFetch("/config/general", {
    method: "PATCH",
    body: JSON.stringify(patch),
    signal,
  })
}

export function listContificoProductoPilar(): Promise<ContificoProductoPilar[]> {
  return apiFetch("/config/contifico-producto-pilar")
}

/** Solo administrativo. */
export function crearContificoProductoPilar(input: {
  nombre_producto: string
  pilar: string
}): Promise<ContificoProductoPilar> {
  return apiFetch("/config/contifico-producto-pilar", {
    method: "POST",
    body: JSON.stringify({ nombre_producto: input.nombre_producto, pilar: input.pilar }),
  })
}

/** Solo administrativo. El nombre no se edita: para corregirlo se borra y se crea de nuevo. */
export function cambiarPilarContificoProducto(id: string, pilar: string): Promise<ContificoProductoPilar> {
  return apiFetch(`/config/contifico-producto-pilar/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ pilar }),
  })
}

/** Solo administrativo. 204. */
export function eliminarContificoProductoPilar(id: string): Promise<void> {
  return apiFetch(`/config/contifico-producto-pilar/${id}`, { method: "DELETE" })
}
