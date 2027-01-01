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
    `/login?volver=${encodeURIComponent(encodeURIComponent(`/permitir-asistente?solicitud=${ID}`))}`,
    `/x?a=${encodeURIComponent(`/conexion-ia/solicitudes/${ID}`)}`,
    `/x?a=${encodeURIComponent(encodeURIComponent(`/conexion-ia/solicitudes/${ID}`))}`,
  ])("en el recorrido: %s", (url) => {
    const limpia = opciones().beforeBreadcrumb({ category: "fetch", message: url, data: { url, status_code: 200 } })
    expect(JSON.stringify(limpia)).not.toContain(ID)
    expect(limpia.data?.status_code).toBe(200)
  })

  it("en listas y objetos anidados, sin cambiar lo demás", () => {
    const fecha = new Date()
    const miga = { category: "console", data: { arguments: [`Falló ${PAGINA}`, { a: [{ url: PAGINA }], n: 1, fecha, nada: null }] } }
    const limpia = opciones().beforeBreadcrumb(miga)
    expect(JSON.stringify(limpia)).not.toContain(ID)
    const [, objeto] = limpia.data!.arguments as [string, { n: number; fecha: Date; nada: null }]
    expect(objeto).toMatchObject({ n: 1, nada: null })
    expect(objeto.fecha).toBe(fecha)
    // Lo que la consola recibió no cambia.
    expect(JSON.stringify(miga)).toContain(ID)
  })

  it("en lo que el error lleva dentro", () => {
    const limpio = opciones().beforeSend({
      type: undefined,
      extra: { datos: { lista: [PAGINA] } },
      exception: { values: [{ stacktrace: { frames: [{ abs_path: PAGINA }] } }] },
    })
    expect(JSON.stringify(limpio)).not.toContain(ID)
  })

  it("un objeto que se contiene a sí mismo, o muy hondo, no lo detiene", () => {
    const circular: Record<string, unknown> = { url: PAGINA }
    circular.yo = circular
    let hondo: Record<string, unknown> = {}
    for (let i = 0; i < 20_000; i++) hondo = { hondo }
    const limpia = opciones().beforeBreadcrumb({ data: { arguments: [circular, hondo] } })
    expect((limpia.data!.arguments as { url: string }[])[0].url).toContain("[filtrado]")
  })

  it("no toca lo demás", () => {
    const miga = { category: "fetch", data: { url: "https://api.ejemplo.com/oportunidades?q=solicitud" } }
    expect(opciones().beforeBreadcrumb(miga)).toEqual(miga)
    expect(opciones().beforeSend({ type: undefined })).toEqual({ type: undefined })
  })
})
