import { apiFetch, apiFetchBlob } from "@/lib/api-client"

export type VentasMeta = {
  activo: boolean
  desde: string | null
  meta_configurado: boolean
  enviadas: number
  con_error: number
}

export type TipoPublico = "clientes" | "potenciales"
export type Publicos = Record<TipoPublico, { incluidos: number; sin_consentimiento: number }>

export type MetaLeads = {
  conectada: boolean
  pagina_id: string | null
  pagina_nombre: string | null
  app_secret_configurado: boolean
  token_verificacion: string
  recibidos: number
  pendientes: number
  ultimo_error: string | null
}

export function getMetaLeads(): Promise<MetaLeads> {
  return apiFetch("/config/meta-leads")
}

export function conectarMetaLeads(body: { app_secret: string; token: string; pagina_id: string }): Promise<MetaLeads> {
  return apiFetch("/config/meta-leads", { method: "POST", body: JSON.stringify(body) })
}

export function desconectarMetaLeads(): Promise<void> {
  return apiFetch("/config/meta-leads", { method: "DELETE" })
}

export function getVentasMeta(): Promise<VentasMeta> {
  return apiFetch("/config/ventas-meta")
}

export function activarVentasMeta(activo: boolean): Promise<VentasMeta> {
  return apiFetch("/config/ventas-meta", { method: "POST", body: JSON.stringify({ activo }) })
}

export function getPublicos(): Promise<Publicos> {
  return apiFetch("/atribucion/publicos")
}

export async function descargarPublico(tipo: TipoPublico): Promise<void> {
  const { blob, filename } = await apiFetchBlob(`/atribucion/publicos/${tipo}.csv`)
  const url = URL.createObjectURL(blob)
  const enlace = document.createElement("a")
  enlace.href = url
  enlace.download = filename ?? `publico-${tipo}.csv`
  enlace.click()
  URL.revokeObjectURL(url)
}
