/** A dónde volver después de entrar. */

/** Solo estas rutas guardan destino; las demás siguen llevando a Inicio. */
export const RUTAS_CON_REGRESO = ["/permitir-asistente"]

const CLAVE = "prometio-destino"
// Barra invertida y caracteres de control: el navegador las convierte o las borra y «/\x» acaba fuera del sitio.
// oxlint-disable-next-line no-control-regex
const PROHIBIDOS = /[\\\u0000-\u001f\u007f-\u009f]/
const BASE = "https://propio.invalid"

/** `raw` si es una ruta propia; si no, «/». */
export function destinoSeguro(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("://") || PROHIBIDOS.test(raw)) {
    return "/"
  }
  // «/..//x» no empieza con «//», pero al resolver los puntos sí.
  return new URL(raw, BASE).pathname.startsWith("//") ? "/" : raw
}

/** La ruta, solo si es propia y de las que guardan destino. */
export function regresoA(raw: string | null | undefined): string | null {
  const destino = destinoSeguro(raw ?? null)
  const ruta = new URL(destino, BASE).pathname.replace(/\/$/, "")
  return RUTAS_CON_REGRESO.includes(ruta) ? destino : null
}

/** El destino que viaja en el estado de navegación hacia /login. */
export function regresoDesdeEstado(state: unknown): string | null {
  const volverA = (state as { volverA?: unknown } | null | undefined)?.volverA
  return typeof volverA === "string" ? regresoA(volverA) : null
}

// Con Google se sale del sitio: el destino viaja en sessionStorage. Si no está disponible, se va a Inicio.
export function guardarDestino(destino: string | null) {
  try {
    if (destino) window.sessionStorage.setItem(CLAVE, destino)
    else window.sessionStorage.removeItem(CLAVE)
  } catch {
    // almacenamiento no disponible: se ignora
  }
}

export function leerDestino(): string | null {
  try {
    return regresoA(window.sessionStorage.getItem(CLAVE))
  } catch {
    return null
  }
}

export function borrarDestino() {
  guardarDestino(null)
}
