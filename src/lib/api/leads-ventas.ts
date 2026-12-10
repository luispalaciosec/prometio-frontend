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

export function getClaveEntrada(): Promise<{ configurada: boolean }> {
  return apiFetch("/config/leads-entrada")
}

export function generarClaveEntrada(): Promise<{ clave: string }> {
  return apiFetch("/config/leads-entrada/clave", { method: "POST" })
}

export function revocarClaveEntrada(): Promise<void> {
  return apiFetch("/config/leads-entrada/clave", { method: "DELETE" })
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
