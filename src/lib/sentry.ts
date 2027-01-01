import * as Sentry from "@sentry/react"

/** El identificador de una solicitud de conexión: en la pantalla de permiso (también como regreso) y en la API. */
const SOLICITUD = /(solicitud(?:=|%3D)|\/conexion-ia\/solicitudes\/)[^&#\s"'%/?]+/gi

function limpiar<T>(valor: T): T {
  return typeof valor === "string" ? (valor.replace(SOLICITUD, (_todo, antes: string) => `${antes}[filtrado]`) as T) : valor
}

function limpiarCampos<T extends object>(objeto: T): T {
  return Object.fromEntries(Object.entries(objeto).map(([clave, valor]) => [clave, limpiar(valor)])) as T
}

function limpiarMiga(miga: Sentry.Breadcrumb): Sentry.Breadcrumb {
  const limpia = limpiarCampos(miga)
  if (miga.data) limpia.data = limpiarCampos(miga.data)
  return limpia
}

function limpiarEvento(evento: Sentry.ErrorEvent): Sentry.ErrorEvent {
  const limpio = limpiarCampos(evento)
  if (evento.request) {
    limpio.request = limpiarCampos(evento.request)
    if (evento.request.headers) limpio.request.headers = limpiarCampos(evento.request.headers)
  }
  if (evento.breadcrumbs) limpio.breadcrumbs = evento.breadcrumbs.map(limpiarMiga)
  if (evento.exception?.values) {
    limpio.exception = { ...evento.exception, values: evento.exception.values.map(limpiarCampos) }
  }
  return limpio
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
    beforeSend: limpiarEvento,
    beforeBreadcrumb: limpiarMiga,
  })
}

/** Asocia los errores al perfil logueado: solo el id, nunca email ni nombre. */
export function sentryUsuario(perfilId: string | null) {
  Sentry.setUser(perfilId ? { id: perfilId } : null)
}
