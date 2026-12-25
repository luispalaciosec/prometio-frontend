import { apiFetch, apiFetchBlob } from "@/lib/api-client"
import type { Organizacion, OrganizacionUpdate, VistaPreviaMarcaInput } from "@/types/organizacion"

export function getOrganizacion(): Promise<Organizacion> {
  return apiFetch("/organizacion")
}

export function updateOrganizacion(input: OrganizacionUpdate): Promise<Organizacion> {
  return apiFetch("/organizacion", {
    method: "PATCH",
    body: JSON.stringify(input),
  })
}

export function uploadLogoOrganizacion(file: File): Promise<Organizacion> {
  const body = new FormData()
  body.append("file", file)
  return apiFetch("/organizacion/logo", { method: "POST", body })
}

export function uploadLogoOscuroOrganizacion(file: File): Promise<Organizacion> {
  const body = new FormData()
  body.append("file", file)
  return apiFetch("/organizacion/logo-oscuro", { method: "POST", body })
}

/** Convertirla puede tardar unos 25 s. No cambia `hoja_modo`: eso se guarda aparte. */
export function uploadHojaOrganizacion(file: File): Promise<Organizacion> {
  const body = new FormData()
  body.append("file", file)
  return apiFetch("/organizacion/hoja", { method: "POST", body })
}

/** La hoja es privada: se lee con la sesión, nunca tiene una dirección pública. */
export async function getHojaOrganizacion(): Promise<Blob> {
  return (await apiFetchBlob("/organizacion/hoja")).blob
}

/** Si estaba en uso, los documentos vuelven a salir sin hoja. */
export function deleteHojaOrganizacion(): Promise<Organizacion> {
  return apiFetch("/organizacion/hoja", { method: "DELETE" })
}

/** PDF de una cotización inventada con lo guardado más este borrador. No guarda nada. */
export async function getVistaPreviaMarca(borrador: VistaPreviaMarcaInput, signal?: AbortSignal): Promise<Blob> {
  const { blob } = await apiFetchBlob("/organizacion/marca/vista-previa", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(borrador),
    signal,
  })
  // El visor incrustado decide por el tipo: no depende de la cabecera que llegue.
  return new Blob([blob], { type: "application/pdf" })
}
