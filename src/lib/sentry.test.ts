import type { Breadcrumb, ErrorEvent } from "@sentry/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { iniciarSentry } from "@/lib/sentry"

const init = vi.hoisted(() => vi.fn())
vi.mock("@sentry/react", () => ({ init, setUser: vi.fn() }))

const ID = "3f2b8c1e-0000-4000-8000-123456789abc"
const PAGINA = `https://app.ejemplo.com/permitir-asistente?solicitud=${ID}&x=1`

function opciones() {
  vi.stubEnv("VITE_SENTRY_DSN", "https://clave@sentry.ejemplo.com/1")
  iniciarSentry()
  return init.mock.calls[0][0] as {
    beforeSend: (evento: ErrorEvent) => ErrorEvent
    beforeBreadcrumb: (miga: Breadcrumb) => Breadcrumb
  }
}

afterEach(() => {
  vi.unstubAllEnvs()
  init.mockReset()
})

describe("la solicitud de conexión no sale hacia Sentry", () => {
  it("en un error: dirección, página anterior, mensaje y recorrido", () => {
    const limpio = opciones().beforeSend({
      type: undefined,
      message: `Falló ${PAGINA}`,
      request: { url: PAGINA, query_string: `solicitud=${ID}&x=1`, headers: { Referer: PAGINA, "User-Agent": "x" } },
      exception: { values: [{ type: "Error", value: `Falló ${PAGINA}` }] },
      breadcrumbs: [{ category: "navigation", data: { from: "/cuenta", to: `/permitir-asistente?solicitud=${ID}` } }],
    })
    expect(JSON.stringify(limpio)).not.toContain(ID)
    expect(limpio.request?.url).toBe("https://app.ejemplo.com/permitir-asistente?solicitud=[filtrado]&x=1")
    expect(limpio.request?.headers?.["User-Agent"]).toBe("x")
    expect(limpio.breadcrumbs?.[0].data?.from).toBe("/cuenta")
  })

  it.each([
    `/permitir-asistente?solicitud=${ID}`,
    `/login?volver=${encodeURIComponent(`/permitir-asistente?solicitud=${ID}&x=1`)}`,
    `https://api.ejemplo.com/conexion-ia/solicitudes/${ID}`,
  ])("en el recorrido: %s", (url) => {
    const limpia = opciones().beforeBreadcrumb({ category: "fetch", message: url, data: { url, status_code: 200 } })
    expect(JSON.stringify(limpia)).not.toContain(ID)
    expect(limpia.data?.status_code).toBe(200)
  })

  it("no toca lo demás", () => {
    const miga = { category: "fetch", data: { url: "https://api.ejemplo.com/oportunidades?q=solicitud" } }
    expect(opciones().beforeBreadcrumb(miga)).toEqual(miga)
    expect(opciones().beforeSend({ type: undefined })).toEqual({ type: undefined })
  })
})
