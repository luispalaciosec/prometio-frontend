import { apiFetch } from "@/lib/api-client"
import type {
  InvitarPerfilInput,
  PerfilAdminUpdate,
  PerfilDesactivado,
  PerfilDetalle,
  PerfilListado,
} from "@/types/perfil"

export function listPerfilesAdmin(equipo?: string): Promise<PerfilListado[]> {
  const query = equipo ? `?equipo=${encodeURIComponent(equipo)}` : ""
  return apiFetch(`/perfiles${query}`)
}

export function getPerfilAdmin(id: string): Promise<PerfilDetalle> {
  return apiFetch(`/perfiles/${id}`)
}

export function invitarPerfil(body: InvitarPerfilInput): Promise<PerfilDetalle> {
  const payload = {
    email: body.email.trim().toLowerCase(),
    nombre_completo: body.nombre_completo.trim(),
    equipo: body.equipo,
    rol_ventas: body.equipo === "ventas" ? body.rol_ventas ?? "vendedor" : null,
    // `undefined` no viaja.
    recibe_leads: body.recibe_leads,
  }
  return apiFetch("/perfiles/invitar", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export function updatePerfilAdmin(id: string, patch: PerfilAdminUpdate): Promise<PerfilDetalle> {
  return apiFetch(`/perfiles/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  })
}

export function desactivarPerfil(id: string): Promise<PerfilDesactivado> {
  return apiFetch(`/perfiles/${id}/desactivar`, { method: "POST" })
}

export function reactivarPerfil(id: string): Promise<PerfilDetalle> {
  return apiFetch(`/perfiles/${id}/reactivar`, { method: "POST" })
}

/** Preferencia de tema del propio usuario (`PATCH /perfiles/me`). */
export function guardarTemaPreferido(tema: "light" | "dark"): Promise<unknown> {
  return apiFetch("/perfiles/me", {
    method: "PATCH",
    body: JSON.stringify({ tema_preferido: tema }),
  })
}

/** Datos propios editables (`GET/PATCH /perfiles/me`). */
export type MiPerfilContacto = {
  telefono: string | null
  linkedin_url: string | null
}

export function getMiPerfil(): Promise<MiPerfilContacto> {
  return apiFetch("/perfiles/me")
}

export function actualizarMiPerfil(cambios: {
  telefono?: string | null
  linkedin_url?: string | null
}): Promise<MiPerfilContacto> {
  return apiFetch("/perfiles/me", {
    method: "PATCH",
    body: JSON.stringify(cambios),
  })
}
