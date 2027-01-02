import { toast } from "sonner"

import { anotarError } from "@/lib/reporte-problema-store"
import { sinSolicitud } from "@/lib/sentry"
import { accesoNuevo, ErrorSinConexion, SESION_TERMINADA, SIN_CONEXION, terminarSesion } from "@/lib/sesion-api"
import { useAuthStore } from "@/store/auth-store"
import type { Faltante } from "@/types/requisitos"

export { ErrorSinConexion, SIN_CONEXION } from "@/lib/sesion-api"

export const FALLO_NUESTRO = "Algo falló de nuestro lado. Intenta de nuevo; si sigue, avísanos."

/** Textos que un servidor manda cuando no sabe qué pasó: no explican nada. */
const SIN_EXPLICACION = [
  "Error interno del servidor",
  "Internal Server Error",
  "Bad Gateway",
  "Service Unavailable",
  "Gateway Timeout",
]

export class ApiError extends Error {
  status: number
  detail: string
  /** Segundos de espera que pidió el backend (429 con Retry-After). */
  retryAfter: number | null
  /** 422 al mover una oportunidad: lo que impide el cambio de etapa. */
  faltantes?: Faltante[]
  /**
   * El servidor explicó el motivo en un texto, escrito para mostrarse. Una lista de validación o un cuerpo sin JSON
   * también llenan `detail`, pero con texto técnico en inglés.
   */
  explicado = false

  /**
   * `detail` es siempre el texto del backend (hay pantallas que lo parsean, p. ej. el cooldown
   * de LinkedIn). `message` puede ser una versión amable para mostrar en toasts.
   */
  constructor(status: number, detail: string, retryAfter: number | null = null, mensaje?: string) {
    super(mensaje ?? detail)
    this.name = "ApiError"
    this.status = status
    this.detail = detail
    this.retryAfter = retryAfter
  }
}

/** Sin respuesta, o con un 5xx, el cambio pudo quedar guardado: no se afirma que no se hizo. */
export function sinConfirmar(error: unknown): boolean {
  return !(error instanceof ApiError) || error.status >= 500
}

/** 409 de una transición: otra petición ya cambió el registro, hay que recargarlo. */
export function esConflicto(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status === 409
}

function leerRetryAfter(response: Response): number | null {
  const raw = response.headers.get("Retry-After")
  if (!raw) {
    return null
  }
  const segundos = Number(raw)
  if (Number.isFinite(segundos)) {
    return Math.max(1, Math.ceil(segundos))
  }
  const fecha = Date.parse(raw)
  return Number.isNaN(fecha) ? null : Math.max(1, Math.ceil((fecha - Date.now()) / 1000))
}

let cerrandoPorCuentaDesactivada = false

/** El backend corta a un usuario desactivado con 403 en cualquier endpoint: se cierra la sesión. */
function cerrarSesionDesactivada(detail: string) {
  if (cerrandoPorCuentaDesactivada) {
    return
  }
  cerrandoPorCuentaDesactivada = true
  toast.error(detail, { id: "cuenta-desactivada", duration: 15_000 })
  void useAuthStore
    .getState()
    .signOut()
    .finally(() => {
      cerrandoPorCuentaDesactivada = false
    })
}

async function errorDeRespuesta(response: Response): Promise<ApiError> {
  let detail = response.statusText
  let faltantes: Faltante[] | undefined
  let explicado = false
  try {
    const body: unknown = await response.json()
    detail = leerDetail(body)
    faltantes = leerFaltantes(body)
    explicado = typeof (body as { detail?: unknown } | null)?.detail === "string"
  } catch {
    /* cuerpo no JSON */
  }
  if (response.status === 429) {
    const espera = leerRetryAfter(response)
    return new ApiError(
      429,
      detail,
      espera,
      espera
        ? `Hiciste muchas solicitudes seguidas. Prueba de nuevo en ${espera} s.`
        : "Hiciste muchas solicitudes seguidas. Espera un momento y prueba de nuevo.",
    )
  }
  if (response.status === 403 && /cuenta est[aá] desactivada/i.test(detail)) {
    cerrarSesionDesactivada(detail)
  }
  explicado &&= !SIN_EXPLICACION.includes(detail)
  const nuestro = response.status >= 500 && !explicado
  const error = new ApiError(response.status, detail, null, nuestro ? FALLO_NUESTRO : undefined)
  error.faltantes = faltantes
  error.explicado = explicado
  return error
}

/** `detail: {mensaje, faltantes}`; el resto de los errores no lo trae. */
function leerFaltantes(body: unknown): Faltante[] | undefined {
  const faltantes = (body as { detail?: { faltantes?: unknown } } | null)?.detail?.faltantes
  return Array.isArray(faltantes) ? (faltantes as Faltante[]) : undefined
}

export function apiBase(): string {
  const fromEnv = import.meta.env.VITE_API_URL?.replace(/\/$/, "")
  if (fromEnv) {
    return fromEnv
  }
  if (import.meta.env.DEV) {
    return "/api-backend"
  }
  throw new Error("Falta VITE_API_URL.")
}

/** Mensaje cuando el servidor no manda ninguno. */
export const SIN_DETALLE = "No se pudo completar la petición."

function leerDetail(body: unknown): string {
  if (body && typeof body === "object" && "detail" in body) {
    const detail = (body as { detail: unknown }).detail
    if (typeof detail === "string") {
      return detail
    }
    if (Array.isArray(detail)) {
      return detail
        .map((item) =>
          item && typeof item === "object" && "msg" in item
            ? String((item as { msg: unknown }).msg)
            : JSON.stringify(item),
        )
        .join(" ")
    }
    if (detail && typeof detail === "object" && "mensaje" in detail && typeof detail.mensaje === "string") {
      return detail.mensaje
    }
  }
  return SIN_DETALLE
}

/** Lo que falla por la red, dicho en español. Una petición cancelada pasa intacta. */
async function conRed<T>(pedir: () => Promise<T>, signal?: AbortSignal | null): Promise<T> {
  try {
    return await pedir()
  } catch (error) {
    throw error instanceof TypeError && !signal?.aborted ? new ErrorSinConexion() : error
  }
}

/** Envía con el acceso de la sesión. Si venció, lo renueva y repite la petición una sola vez. */
async function pedirConSesion(path: string, init: RequestInit, headers: Headers): Promise<Response> {
  const pedir = (acceso?: string) => {
    if (acceso) {
      headers.set("Authorization", `Bearer ${acceso}`)
    }
    return conRed(() => fetch(`${apiBase()}${path}`, { ...init, headers: new Headers(headers) }), init.signal)
  }

  const { session } = useAuthStore.getState()
  const response = await pedir(session?.access_token)
  if (response.status !== 401 || !session?.access_token) {
    return response
  }
  const acceso = await accesoNuevo(session)
  if (acceso) {
    const segunda = await pedir(acceso)
    if (segunda.status !== 401) {
      return segunda
    }
    terminarSesion({ ...session, access_token: acceso })
  }
  throw new ApiError(401, SESION_TERMINADA)
}

/** Lo que comparten `apiFetch` y `apiFetchBlob`: envía, lee la respuesta y anota el último error. */
async function enviar<T>(
  path: string,
  init: RequestInit,
  headers: Headers,
  leer: (response: Response) => Promise<T>,
): Promise<T> {
  try {
    const response = await pedirConSesion(path, init, headers)
    if (!response.ok) {
      throw await errorDeRespuesta(response)
    }
    return await leer(response)
  } catch (error) {
    anotar(error, path, init.method)
    throw error
  }
}

/** Lo único que se anota del mensaje: un texto del servidor puede nombrar a un cliente. */
const TEXTOS_NUESTROS = [SIN_CONEXION, SESION_TERMINADA, FALLO_NUESTRO]

/** Para «Algo no me funciona». Lo que falla al enviar ese aviso no cuenta: taparía el error que se quiere contar. */
function anotar(error: unknown, path: string, metodo = "GET") {
  const ruta = sinSolicitud(path.split(/[?#]/)[0])
  if (ruta === "/reportes-problema" || !useAuthStore.getState().session) {
    return
  }
  if (error instanceof ApiError || error instanceof ErrorSinConexion) {
    const estado = error instanceof ApiError ? error.status : "sin conexión"
    const texto = TEXTOS_NUESTROS.includes(error.message) ? ` · ${error.message}` : ""
    anotarError(`${metodo} ${ruta} · ${estado}${texto}`)
  }
}

/** `alRecibir` lee lo que no va en el cuerpo de una respuesta correcta (p. ej. una cabecera). */
export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  alRecibir?: (response: Response) => void,
): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set("Accept", "application/json")
  if (init.body && !headers.has("Content-Type") && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json")
  }
  return enviar(path, init, headers, async (response) => {
    alRecibir?.(response)
    if (response.status === 204) {
      return undefined as T
    }
    try {
      return await conRed(() => response.json() as Promise<T>, init.signal)
    } catch (error) {
      // Una respuesta que no es JSON: el navegador lo explica en inglés. Va como 502 porque lo
      // pedido pudo guardarse, y menos de 500 se lee como «rechazado, no se guardó nada».
      throw error instanceof SyntaxError ? new ApiError(502, SIN_DETALLE, null, FALLO_NUESTRO) : error
    }
  })
}

function extraerFilename(disposition: string | null): string | null {
  if (!disposition) {
    return null
  }
  const utf8 = disposition.match(/filename\*=UTF-8''([^;]+)/i)
  if (utf8?.[1]) {
    try {
      return decodeURIComponent(utf8[1])
    } catch {
      return utf8[1]
    }
  }
  const quoted = disposition.match(/filename="([^"]+)"/i)
  if (quoted?.[1]) {
    return quoted[1]
  }
  const plain = disposition.match(/filename=([^;]+)/i)
  return plain?.[1]?.trim() ?? null
}

export async function apiFetchBlob(
  path: string,
  init: RequestInit = {},
): Promise<{ blob: Blob; filename: string | null }> {
  return enviar(path, init, new Headers(init.headers), async (response) => ({
    blob: await conRed(() => response.blob(), init.signal),
    filename: extraerFilename(response.headers.get("Content-Disposition")),
  }))
}

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

export function extraerUuid(texto: string): string | null {
  return texto.match(UUID_RE)?.[0] ?? null
}
