import type { Session } from "@supabase/supabase-js"

/**
 * Qué sesión se cerró a propósito, para las demás pestañas: Supabase les avisa igual (`SIGNED_OUT`) cuando alguien
 * sale que cuando la sesión muere. Lleva el identificador de esa sesión: no hace falta borrarla, la siguiente trae otro.
 */
const CLAVE = "prometio-salida"

/** El `session_id` del acceso: no cambia al renovarlo. */
function idDe(sesion: Session | null): string | null {
  try {
    const datos = sesion!.access_token.split(".")[1].replaceAll("-", "+").replaceAll("_", "/")
    return (JSON.parse(atob(datos)) as { session_id?: string }).session_id ?? null
  } catch {
    return null
  }
}

/** Renovar el acceso cambia el objeto, no la sesión. */
export function mismaSesion(una: Session | null, otra: Session | null): boolean {
  const id = idDe(una)
  return una === otra || (id !== null && id === idDe(otra))
}

export function marcarSalida(sesion: Session | null) {
  const id = idDe(sesion)
  try {
    if (id) window.localStorage.setItem(CLAVE, id)
  } catch {
    // almacenamiento no disponible: se ignora
  }
}

export function salioEnOtraPestana(sesion: Session): boolean {
  try {
    const marca = window.localStorage.getItem(CLAVE)
    return marca !== null && marca === idDe(sesion)
  } catch {
    // Sin almacenamiento no se puede saber: mejor callar que avisar a quien salió.
    return true
  }
}
