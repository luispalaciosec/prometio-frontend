import { AuthApiError, AuthRetryableFetchError, type Session } from "@supabase/supabase-js"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError, apiFetch, apiFetchBlob, ErrorSinConexion, FALLO_NUESTRO, SIN_CONEXION } from "@/lib/api-client"
import { leerDestinoDeSesion } from "@/lib/destino"
import { reiniciarReporte, ultimoError } from "@/lib/reporte-problema-store"
import { SESION_TERMINADA } from "@/lib/sesion-api"
import { useAuthStore } from "@/store/auth-store"

const auth = vi.hoisted(() => ({ refreshSession: vi.fn(), signOut: vi.fn() }))
vi.mock("@/lib/supabase", () => ({ supabase: { auth } }))

const responde = (estado: number, cuerpo: string) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(cuerpo, { status: estado })))

const errorDe = async () => {
  const error = await apiFetch("/x").catch((e: unknown) => e)
  expect(error).toBeInstanceOf(ApiError)
  return error as ApiError
}

describe("ApiError.explicado", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("es cierto cuando el servidor explica el motivo en un texto", async () => {
    responde(422, JSON.stringify({ detail: "Ya existe." }))
    const error = await errorDe()
    expect([error.explicado, error.detail]).toEqual([true, "Ya existe."])
  })

  it.each([
    ["una lista de validación", JSON.stringify({ detail: [{ msg: "Field required" }] })],
    ["un cuerpo sin JSON", "<html>Bad gateway</html>"],
    ["un JSON sin motivo", "{}"],
  ])("no lo es con %s", async (_caso, cuerpo) => {
    responde(422, cuerpo)
    expect((await errorDe()).explicado).toBe(false)
  })
})

const sesion = (access_token: string, id = "u1") => ({ access_token, user: { id } }) as Session
const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado })
const accesoDe = (init?: RequestInit) => new Headers(init?.headers).get("Authorization")
const falla = (promesa: Promise<unknown>) =>
  promesa.then(
    () => expect.fail("debía fallar"),
    (error: unknown) => error as Error,
  )

/** Un servidor que solo acepta estos accesos. */
function servidor(...aceptados: string[]) {
  const pedir = vi.fn(async (_url: string, init?: RequestInit) =>
    aceptados.some((acceso) => accesoDe(init) === `Bearer ${acceso}`)
      ? json(200, { ok: true })
      : json(401, { detail: "Token inválido o expirado" }),
  )
  vi.stubGlobal("fetch", pedir)
  return pedir
}

beforeEach(() => {
  auth.refreshSession.mockReset()
  auth.signOut.mockReset()
  auth.signOut.mockResolvedValue({ error: null })
  window.sessionStorage.clear()
  window.localStorage.clear()
  window.history.replaceState(null, "", "/pipeline/op-1?vista=notas")
  useAuthStore.setState({ session: null, user: null, perfil: null })
  reiniciarReporte()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("sin conexión", () => {
  it.each([
    ["apiFetch", () => apiFetch("/x")],
    ["apiFetchBlob", () => apiFetchBlob("/x")],
  ])("%s lo dice en español y sigue siendo un TypeError", async (_caso, pedir) => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")))
    const error = await falla(pedir())
    expect(error).toBeInstanceOf(ErrorSinConexion)
    expect(error).toBeInstanceOf(TypeError)
    expect(error.message).toBe(SIN_CONEXION)
  })

  it("también si se corta a mitad de la respuesta", async () => {
    const cortada = { ok: true, status: 200, json: () => Promise.reject(new TypeError("network error")) }
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(cortada))
    expect(await falla(apiFetch("/x"))).toBeInstanceOf(ErrorSinConexion)
  })

  it("una petición cancelada pasa intacta y no cuenta como error", async () => {
    const cancelada = new DOMException("cancelada", "AbortError")
    useAuthStore.setState({ session: sesion("a") })
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(cancelada))
    expect(await falla(apiFetch("/x"))).toBe(cancelada)
    expect(ultimoError()).toBeNull()
  })

  it("una cancelada con un motivo propio tampoco se disfraza", async () => {
    const control = new AbortController()
    const motivo = new TypeError("ya no hace falta")
    control.abort(motivo)
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(motivo))
    expect(await falla(apiFetch("/x", { signal: control.signal }))).toBe(motivo)
  })
})

describe("acceso vencido", () => {
  beforeEach(() => useAuthStore.getState().setSession(sesion("viejo")))

  const renueva = (acceso = "nuevo") =>
    auth.refreshSession.mockImplementation(async () => ({ data: { session: sesion(acceso) }, error: null }))

  it("diez peticiones a la vez: una sola renovación y cada una se repite una vez", async () => {
    renueva()
    const pedir = servidor("nuevo")
    const respuestas = await Promise.all(Array.from({ length: 10 }, (_, i) => apiFetch(`/x/${i}`)))
    expect(respuestas).toEqual(Array(10).fill({ ok: true }))
    expect(auth.refreshSession).toHaveBeenCalledTimes(1)
    expect(pedir).toHaveBeenCalledTimes(20)
    expect(useAuthStore.getState().session?.access_token).toBe("nuevo")
  })

  it("la petición repetida lleva lo mismo que la primera", async () => {
    renueva()
    const pedir = servidor("nuevo")
    await apiFetch("/x", { method: "POST", body: '{"a":1}' })
    const [primera, segunda] = pedir.mock.calls.map(([, init]) => init!)
    expect([segunda.method, segunda.body]).toEqual([primera.method, primera.body])
    expect(new Headers(segunda.headers).get("Content-Type")).toBe("application/json")
  })

  it("las descargas también se renuevan", async () => {
    renueva()
    servidor("nuevo")
    expect((await apiFetchBlob("/x.pdf")).blob.size).toBeGreaterThan(0)
  })

  it("si otra petición ya lo renovó mientras tanto, usa ese", async () => {
    const pedir = vi.fn(async (_url: string, init?: RequestInit) => {
      if (accesoDe(init) === "Bearer nuevo") return json(200, { ok: true })
      useAuthStore.getState().setSession(sesion("nuevo"))
      return json(401, { detail: "Token inválido o expirado" })
    })
    vi.stubGlobal("fetch", pedir)
    await expect(apiFetch("/x")).resolves.toEqual({ ok: true })
    expect(auth.refreshSession).not.toHaveBeenCalled()
  })

  it("no repite la petición con el acceso de otra persona", async () => {
    const pedir = vi.fn(async () => {
      useAuthStore.getState().setSession(sesion("de-otra", "u2"))
      return json(401, { detail: "Token inválido o expirado" })
    })
    vi.stubGlobal("fetch", pedir)
    await falla(apiFetch("/x", { method: "POST" }))
    expect(pedir).toHaveBeenCalledTimes(1)
    expect(useAuthStore.getState().session?.access_token).toBe("de-otra")
  })

  it("sin sesión, un 401 no intenta renovar", async () => {
    useAuthStore.setState({ session: null, user: null })
    servidor()
    expect(await falla(apiFetch("/x"))).toMatchObject({ status: 401 })
    expect(auth.refreshSession).not.toHaveBeenCalled()
  })

  it.each([
    ["sin red", new AuthRetryableFetchError("Failed to fetch", 0)],
    ["demasiadas renovaciones", new AuthApiError("rate limit", 429, "over_request_rate_limit")],
  ])("si la renovación no se pudo hacer (%s), la sesión sigue", async (_caso, error) => {
    const aviso = vi.spyOn(toast, "error")
    auth.refreshSession.mockResolvedValue({ data: { session: null }, error })
    servidor()
    expect(await falla(apiFetch("/x"))).toBeInstanceOf(ErrorSinConexion)
    expect(useAuthStore.getState().session?.access_token).toBe("viejo")
    expect(auth.signOut).not.toHaveBeenCalled()
    expect(aviso).not.toHaveBeenCalled()
    expect(leerDestinoDeSesion("u1")).toBeNull()
  })

  const terminada = async (pedidos: Promise<unknown>[], aviso: { mock: { calls: unknown[][] } }) => {
    for (const error of await Promise.all(pedidos.map(falla))) {
      expect(error).toMatchObject({ status: 401, message: SESION_TERMINADA })
    }
    expect(useAuthStore.getState().session).toBeNull()
    expect(leerDestinoDeSesion("u1")).toBe("/pipeline/op-1?vista=notas")
    // Un solo aviso en pantalla: los repetidos llevan el mismo identificador.
    expect(new Set(aviso.mock.calls.map(([texto, o]) => `${texto}|${(o as { id: string }).id}`)).size).toBe(1)
    expect(aviso.mock.calls[0][0]).toBe(SESION_TERMINADA)
  }

  it("segundo 401: cierra la sesión, avisa una vez y guarda dónde estaba", async () => {
    const aviso = vi.spyOn(toast, "error")
    renueva()
    const pedir = servidor()
    await terminada([apiFetch("/a"), apiFetch("/b"), apiFetch("/c")], aviso)
    expect(pedir).toHaveBeenCalledTimes(6)
    expect(auth.signOut).toHaveBeenCalledTimes(1)
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" })
  })

  /** Como la librería: con el acceso ya vencido, todo rechazo que no sea de red borra la sesión y emite SIGNED_OUT. */
  const supabaseCierra = (error: unknown) =>
    auth.refreshSession.mockImplementation(async () => {
      useAuthStore.setState({ session: null, user: null })
      window.history.replaceState(null, "", "/login")
      return { data: { session: null }, error }
    })

  it("renovación rechazada: igual, aunque Supabase ya haya cerrado y cambiado de pantalla", async () => {
    const aviso = vi.spyOn(toast, "error")
    supabaseCierra(new AuthApiError("usado", 400, "refresh_token_not_found"))
    servidor()
    await terminada([apiFetch("/a"), apiFetch("/b")], aviso)
  })

  it("un 429 al renovar con el acceso vencido también termina la sesión: no es falta de conexión", async () => {
    const aviso = vi.spyOn(toast, "error")
    supabaseCierra(new AuthApiError("rate limit", 429, "over_request_rate_limit"))
    servidor()
    await terminada([apiFetch("/a"), apiFetch("/b")], aviso)
  })

  it("si se salió a propósito en otra pestaña, no avisa ni guarda destino", async () => {
    const aviso = vi.spyOn(toast, "error")
    const acceso = `x.${btoa(JSON.stringify({ session_id: "s1" }))}.x`
    useAuthStore.setState({ session: sesion(acceso) })
    window.localStorage.setItem("prometio-salida", "s1")
    supabaseCierra(new AuthApiError("sin sesión", 400, "session_not_found"))
    servidor()
    await falla(apiFetch("/a"))
    expect(aviso).not.toHaveBeenCalled()
    expect(leerDestinoDeSesion("u1")).toBeNull()
  })

  it("salir a propósito en medio de la renovación no avisa ni guarda destino", async () => {
    const aviso = vi.spyOn(toast, "error")
    auth.refreshSession.mockImplementation(async () => {
      await useAuthStore.getState().signOut()
      return { data: { session: null }, error: new AuthApiError("sin sesión", 400, "session_not_found") }
    })
    servidor()
    await falla(apiFetch("/a"))
    expect(aviso).not.toHaveBeenCalled()
    expect(leerDestinoDeSesion("u1")).toBeNull()
  })
})

describe("fallos del servidor", () => {
  it("una respuesta correcta que no se entiende no muestra texto técnico", async () => {
    responde(200, "<html>")
    const error = (await falla(apiFetch("/x"))) as ApiError
    expect(error.message).toBe(FALLO_NUESTRO)
    // Menos de 500 significaría «rechazado, no se guardó nada».
    expect(error.status).toBeGreaterThanOrEqual(500)
  })

  it.each([
    ["el 500 genérico", 500, { detail: "Error interno del servidor" }],
    ["un 502 del alojamiento", 502, { message: "Application failed to respond" }],
    ["un 503 en inglés", 503, { detail: "Service Unavailable" }],
  ])("%s dice que es nuestro", async (_caso, estado, cuerpo) => {
    vi.stubGlobal("fetch", vi.fn(async () => json(estado, cuerpo)))
    expect(await falla(apiFetch("/x"))).toMatchObject({ message: FALLO_NUESTRO, status: estado, explicado: false })
  })

  it("`detail` sigue siendo el texto del servidor", async () => {
    responde(500, JSON.stringify({ detail: "Error interno del servidor" }))
    expect((await errorDe()).detail).toBe("Error interno del servidor")
  })

  it.each([502, 503])("un %i explicado se muestra tal cual", async (estado) => {
    responde(estado, JSON.stringify({ detail: "Contífico no respondió" }))
    expect(await errorDe()).toMatchObject({ message: "Contífico no respondió", explicado: true })
  })
})

describe("último error", () => {
  beforeEach(() => useAuthStore.getState().setSession(sesion("a")))

  it("guarda método, ruta sin parámetros, estado y nuestro texto, solo en memoria", async () => {
    const guardar = vi.spyOn(Storage.prototype, "setItem")
    responde(500, "{}")
    await falla(apiFetch("/contactos?q=Ana+Ruiz", { method: "POST" }))
    expect(ultimoError()).toBe(`POST /contactos · 500 · ${FALLO_NUESTRO}`)
    expect(guardar).not.toHaveBeenCalled()
  })

  it("sin conexión también queda", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")))
    await falla(apiFetch("/contactos"))
    expect(ultimoError()).toBe(`GET /contactos · sin conexión · ${SIN_CONEXION}`)
  })

  it("no lleva el identificador de una solicitud de conexión", async () => {
    responde(410, JSON.stringify({ detail: "La solicitud venció." }))
    await falla(apiFetch("/conexion-ia/solicitudes/secreto-1"))
    expect(ultimoError()).not.toContain("secreto-1")
  })

  it("el fallo del propio aviso no reemplaza al que se quería contar", async () => {
    responde(422, JSON.stringify({ detail: "Falta el valor." }))
    await falla(apiFetch("/cotizaciones"))
    responde(503, JSON.stringify({ detail: "No se pudo enviar tu aviso." }))
    await falla(apiFetch("/reportes-problema", { method: "POST" }))
    expect(ultimoError()).toBe("GET /cotizaciones · 422")
  })

  it.each([
    [409, "Ana Ruiz ya existe con el correo ana@ejemplo.com."],
    [503, "No se pudo escribir a ana@ejemplo.com."],
  ])("nunca lleva lo que escribió el servidor: puede nombrar a un cliente (%i)", async (estado, detail) => {
    responde(estado, JSON.stringify({ detail }))
    await falla(apiFetch("/contactos", { method: "POST" }))
    expect(ultimoError()).toBe(`POST /contactos · ${estado}`)
  })

  it("se olvida al cerrar la sesión", async () => {
    responde(422, JSON.stringify({ detail: "Falta el valor." }))
    await falla(apiFetch("/cotizaciones"))
    await useAuthStore.getState().signOut()
    expect(ultimoError()).toBeNull()
  })
})
