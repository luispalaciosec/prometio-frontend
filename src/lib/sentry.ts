import * as Sentry from "@sentry/react"

/**
 * El identificador de una solicitud de conexión: en la pantalla de permiso (también como regreso) y en la API. Los
 * signos pueden venir codificados una o más veces.
 */
const SOLICITUD = /(solicitud(?:=|%(?:25)*3D)|(?:\/|%(?:25)*2F)conexion-ia(?:\/|%(?:25)*2F)solicitudes(?:\/|%(?:25)*2F))[^&#\s"'%/?]+/gi

/** El texto sin identificadores de solicitudes. */
export const sinSolicitud = (texto: string) =>
  texto.replace(SOLICITUD, (_todo, antes: string) => `${antes}[filtrado]`)

/** Lo más hondo que se revisa: lo que usa un error de Sentry cabe de sobra. */
const HONDURA = 10

/** Una copia sin identificadores, también dentro de listas y objetos. Lo que no es un dato simple queda tal cual. */
function limpiar<T>(valor: T, hondura = HONDURA, hechos = new WeakMap<object, unknown>()): T {
  if (typeof valor === "string") {
    return sinSolicitud(valor) as T
  }
  if (typeof valor !== "object" || valor === null || hondura === 0) return valor
  const tipo: unknown = Object.getPrototypeOf(valor)
  if (!Array.isArray(valor) && tipo !== Object.prototype && tipo !== null) return valor
  // Lo ya copiado se reutiliza: un objeto puede contenerse a sí mismo.
  if (hechos.has(valor)) return hechos.get(valor) as T
  const copia: Record<string, unknown> | unknown[] = Array.isArray(valor) ? [] : {}
  hechos.set(valor, copia)
  for (const [clave, dentro] of Object.entries(valor)) {
    ;(copia as Record<string, unknown>)[clave] = limpiar(dentro, hondura - 1, hechos)
  }
  return copia as T
}

/**
 * Sentry solo arranca si hay DSN (proyecto propio del frontend, distinto del backend).
 * En dev local sin `VITE_SENTRY_DSN` no hace nada.
 */
export function iniciarSentry() {
  const dsn = import.meta.env.VITE_SENTRY_DSN
  if (!dsn) {
    return
  }
  Sentry.init({
    dsn,
    environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || import.meta.env.MODE,
    tracesSampleRate: 0,
    beforeSend: (evento) => limpiar(evento),
    beforeBreadcrumb: (miga) => limpiar(miga),
  })
}

/** Asocia los errores al perfil logueado: solo el id, nunca email ni nombre. */
export function sentryUsuario(perfilId: string | null) {
  Sentry.setUser(perfilId ? { id: perfilId } : null)
}
