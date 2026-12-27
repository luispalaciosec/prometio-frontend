import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { BrowserRouter } from "react-router-dom"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { AppRoutes } from "@/App"
import { ThemeProvider } from "@/components/theme-provider"
import { ApiError } from "@/lib/api-client"
import { rangoMensual } from "@/lib/meta-comercial"
import { reiniciarPuestaEnMarcha } from "@/lib/puesta-en-marcha-store"
import { mesActualEmpresa } from "@/lib/regional"
import { useAuthStore } from "@/store/auth-store"
import { estadoPuesta } from "@/test/puesta-en-marcha"
import { PRUEBA_PERU, sinRegional, usarRegional } from "@/test/regional"
import type { Perfil } from "@/types/perfil"
import type { EstadoPuestaEnMarcha } from "@/types/puesta-en-marcha"

const apiFetch = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiFetch,
}))

type Fila = Record<string, unknown>

/** Lo que tarda cada respuesta: ninguna prueba debe contar con que sea instantánea. */
const DEMORA_MS = 3

const RUTA = "/puesta-en-marcha?paso=meta"
const RUTA_2 = `${RUTA}&parte=2`
const EMPRESA = { perfil_id: null, periodo_tipo: "mensual" }

let puesta: EstadoPuestaEnMarcha
let metas: Fila[]
let config: Fila
/** Lo que falla al crear, en orden. */
let fallos: Error[]
/** La meta queda creada aunque se pierda la respuesta. */
let respuestaPerdida: boolean
/** Lecturas de metas que fallan: qué número de lectura (desde 1). */
let lecturasQueFallan: number[]
/** Lo que se espera antes de responder a un cambio de meta. */
let espera: Promise<void>

const enviados = (metodo: string, ruta: string) =>
  apiFetch.mock.calls
    .filter(([path, init]) => path === ruta && (init as RequestInit | undefined)?.method === metodo)
    .map(([, init]) => JSON.parse(String((init as RequestInit).body ?? "null")) as Fila)
/** Todo lo que se escribió en el servidor, en orden. */
const escrituras = () =>
  apiFetch.mock.calls
    .filter(([, init]) => (init as RequestInit | undefined)?.method)
    .map(([path, init]) => `${(init as RequestInit).method} ${path}`)
const url = () => window.location.pathname + window.location.search
const continuar = () => {
  const boton = screen.getByRole("button", { name: "Guardar y continuar" })
  boton.focus()
  fireEvent.click(boton)
}
const creadas = () => enviados("POST", "/metas-comerciales")
const editadas = (id: string) => enviados("PATCH", `/metas-comerciales/${id}`)
const generales = () => enviados("PATCH", "/config/general")
const mesDeHoy = () => rangoMensual(mesActualEmpresa())
const monto = () => screen.getByLabelText<HTMLInputElement>(/^Meta de/)
const mediana = () => screen.getByLabelText<HTMLInputElement>(/^Venta mediana desde/)
const grande = () => screen.getByLabelText<HTMLInputElement>(/^Venta grande desde/)
const escribir = (campo: HTMLInputElement, value: string) => fireEvent.change(campo, { target: { value } })
const texto = () => document.querySelector("main form")?.textContent ?? ""

async function montar(ruta = RUTA) {
  window.history.replaceState(null, "", ruta)
  useAuthStore.setState({
    session: { user: { id: "p1" } } as never,
    user: { id: "p1" } as never,
    perfil: { id: "p1", nombre_completo: "Ana", equipo: "administrativo", rol_ventas: null, activo: true, organizacion_id: "org-1", email: "a@x.com" } as Perfil,
    loading: false,
  })
  render(
    <ThemeProvider defaultTheme="light" storageKey="test-theme">
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </ThemeProvider>,
  )
  await screen.findByRole("heading", { level: 2, name: ruta === RUTA ? "Tu meta" : "Qué es una venta grande para ti" })
}

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => {}
  Element.prototype.scrollIntoView ??= () => {}
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.matchMedia ??= ((media: string) => ({
    matches: false, media, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
})

beforeEach(() => {
  apiFetch.mockReset()
  sinRegional()
  reiniciarPuestaEnMarcha()
  puesta = estadoPuesta({ uso: "listo" })
  metas = []
  config = { pais: "EC", moneda: "USD", nombre_impuesto: "IVA", modulo_contifico: false, score_monto_medio: null, score_monto_alto: null }
  fallos = []
  respuestaPerdida = false
  lecturasQueFallan = []
  espera = Promise.resolve()
  let lecturas = 0
  apiFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    await new Promise((resolve) => setTimeout(resolve, DEMORA_MS))
    const cuerpo = (init?.body ? JSON.parse(String(init.body)) : {}) as Fila
    if (path === "/config/general") {
      if (init?.method) config = { ...config, ...cuerpo }
      return config
    }
    if (path === "/metas-comerciales") {
      const fallo = fallos.shift()
      if (fallo && !respuestaPerdida) throw fallo
      const nueva = { id: `m${metas.length + 1}`, ...cuerpo }
      metas.push(nueva)
      if (fallo) throw fallo
      return nueva
    }
    if (path.startsWith("/metas-comerciales?")) {
      lecturas += 1
      if (lecturasQueFallan.includes(lecturas)) throw new TypeError("Failed to fetch")
      return [...metas]
    }
    if (path.startsWith("/metas-comerciales/")) {
      await espera
      metas = metas.map((m) => (path.endsWith(String(m.id)) ? { ...m, ...cuerpo } : m))
      return metas.find((m) => path.endsWith(String(m.id)))
    }
    if (path === "/puesta-en-marcha") return puesta
    if (path === "/puesta-en-marcha/meta") {
      puesta = estadoPuesta({ uso: "listo", meta: "listo" })
      return puesta
    }
    return []
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("Tu meta: cuánto vender este mes", () => {
  it("sin meta, la crea para este mes y toda la empresa, y pasa a la parte 2", async () => {
    await montar()
    escribir(monto(), "$ 12.000,50")
    continuar()
    await waitFor(() => expect(url()).toBe(RUTA_2))
    expect(creadas()).toEqual([{ ...EMPRESA, ...mesDeHoy(), monto: 12000.5 }])
  })

  it("con una meta vigente cambia esa y no crea otra", async () => {
    metas = [
      { id: "vieja", ...EMPRESA, fecha_inicio: "2020-01-01", fecha_fin: "2020-01-31", monto: 1 },
      { id: "luz", ...EMPRESA, perfil_id: "p2", ...mesDeHoy(), monto: 2 },
      { id: "trimestre", ...EMPRESA, periodo_tipo: "trimestral", ...mesDeHoy(), monto: 3 },
      { id: "esta", ...EMPRESA, ...mesDeHoy(), monto: 5000 },
    ]
    await montar()
    expect(monto().value).toBe("5000")
    escribir(monto(), "8000")
    continuar()
    await waitFor(() => expect(url()).toBe(RUTA_2))
    expect(editadas("esta")).toEqual([{ monto: 8000 }])
    expect(creadas()).toEqual([])
  })

  it("con la meta sin tocar no manda nada", async () => {
    metas = [{ id: "esta", ...EMPRESA, ...mesDeHoy(), monto: 20.125 }]
    await montar()
    continuar()
    await waitFor(() => expect(url()).toBe(RUTA_2))
    expect(escrituras()).toEqual([])
  })

  it.each([
    ["", "El monto tiene que ser un número mayor a cero."],
    ["0", "El monto tiene que ser un número mayor a cero."],
    ["-5", "El monto tiene que ser un número mayor a cero."],
    ["1.500", "dos formas"],
  ])("con «%s» no se envía y enfoca el campo", async (valor, mensaje) => {
    await montar()
    escribir(monto(), valor)
    continuar()
    await waitFor(() => expect(monto().getAttribute("aria-invalid")).toBe("true"))
    expect(texto()).toContain(mensaje)
    expect(document.activeElement).toBe(monto())
    expect(escrituras()).toEqual([])
  })

  it("si se pierde la respuesta al crearla, la busca y no crea otra", async () => {
    fallos = [new TypeError("Failed to fetch")]
    respuestaPerdida = true
    await montar()
    escribir(monto(), "8000")
    continuar()
    await waitFor(() => expect(url()).toBe(RUTA_2))
    expect(creadas()).toHaveLength(1)
    expect(metas).toHaveLength(1)
  })

  it("si tampoco puede leer, lo dice, y al repetir mira antes de crear", async () => {
    fallos = [new ApiError(504, "Gateway Timeout")]
    respuestaPerdida = true
    lecturasQueFallan = [3]
    await montar()
    escribir(monto(), "8000")
    continuar()
    expect((await screen.findByRole("alert")).textContent).toContain("No pudimos confirmar si tu meta quedó guardada")
    expect(monto().value).toBe("8000")
    continuar()
    await waitFor(() => expect(url()).toBe(RUTA_2))
    expect(metas).toHaveLength(1)
    expect(creadas()).toHaveLength(1)
  })

  it("si de verdad no se creó, se queda con lo escrito y al repetir la crea", async () => {
    fallos = [new TypeError("Failed to fetch")]
    await montar()
    escribir(monto(), "8000")
    continuar()
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo guardar")
    continuar()
    await waitFor(() => expect(url()).toBe(RUTA_2))
    expect(metas).toHaveLength(1)
  })

  it("si alguien ya la creó mientras tanto, cambia esa", async () => {
    await montar()
    metas = [{ id: "otra", ...EMPRESA, ...mesDeHoy(), monto: 3000 }]
    escribir(monto(), "8000")
    continuar()
    await waitFor(() => expect(url()).toBe(RUTA_2))
    expect(creadas()).toEqual([])
    expect(editadas("otra")).toEqual([{ monto: 8000 }])
  })

  it("lo que se escribe mientras guarda no se pierde: se queda y lo dice", async () => {
    let responder = () => {}
    espera = new Promise((resolve) => (responder = resolve))
    metas = [{ id: "esta", ...EMPRESA, ...mesDeHoy(), monto: 5000 }]
    await montar()
    escribir(monto(), "8000")
    continuar()
    await waitFor(() => expect(editadas("esta")).toHaveLength(1))
    escribir(monto(), "9000")
    await act(async () => responder())
    expect((await screen.findByRole("alert")).textContent).toContain("Cambiaste algo mientras se guardaba")
    expect([monto().value, url()]).toEqual(["9000", RUTA])
  })

  it("el mes es el de la empresa y no el del equipo, y dice que la meta no se repite", async () => {
    // En Madrid ya es 1 de enero; en América y en UTC sigue siendo diciembre.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-31T23:30:00Z") })
    Object.assign(config, { pais: "ES", moneda: "EUR", zona_horaria: "Europe/Madrid" })
    metas = [{ id: "diciembre", ...EMPRESA, fecha_inicio: "2026-12-01", fecha_fin: "2026-12-31", monto: 5000 }]
    await montar()
    // Lo que recuerde el resto de la aplicación no cuenta: manda la configuración recién leída.
    // (Al cambiarlo, la aplicación vuelve a montar la pantalla.)
    usarRegional(PRUEBA_PERU)
    expect((await screen.findByLabelText<HTMLInputElement>(/^Meta de enero/)).value).toBe("")
    expect(texto()).toContain("Vale solo para enero. La de febrero la pones en Meta comercial.")
    expect(screen.getByRole("link", { name: "Meta comercial" }).getAttribute("href")).toBe("/configuracion/meta-comercial")
    escribir(monto(), "8000")
    continuar()
    await waitFor(() => expect(url()).toBe(RUTA_2))
    expect(creadas()).toEqual([{ ...EMPRESA, fecha_inicio: "2027-01-01", fecha_fin: "2027-01-31", monto: 8000 }])
    expect(editadas("diciembre")).toEqual([])
  })

  it("si el mes cambia con la pantalla abierta, guarda el mes que muestra y no toca el nuevo", async () => {
    // 23:30 del 31 de diciembre en Guayaquil.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-01T04:30:00Z") })
    metas = [{ id: "enero", ...EMPRESA, fecha_inicio: "2027-01-01", fecha_fin: "2027-01-31", monto: 5000 }]
    await montar()
    expect(texto()).toContain("Meta de diciembre")
    vi.setSystemTime(new Date("2027-01-01T05:30:00Z"))
    escribir(monto(), "8000")
    expect(texto()).toContain("Meta de diciembre")
    expect(texto()).toContain("La de enero la pones en")
    continuar()
    await waitFor(() => expect(url()).toBe(RUTA_2))
    expect(editadas("enero")).toEqual([])
    expect(creadas()).toEqual([{ ...EMPRESA, fecha_inicio: "2026-12-01", fecha_fin: "2026-12-31", monto: 8000 }])
  })

  it("en diciembre, la siguiente es la de enero", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-01T03:00:00Z") })
    await montar()
    expect(texto()).toContain("Vale solo para diciembre. La de enero la pones en Meta comercial.")
  })

  it.each([
    [false, "ventas ganadas", "Contífico"],
    [true, "Contífico", "ventas ganadas"],
  ])("con Contífico %s dice con qué se mide", async (contifico, dice, calla) => {
    config.modulo_contifico = contifico
    await montar()
    expect(texto()).toContain(dice)
    expect(texto()).toContain("sin IVA")
    expect(texto()).not.toContain(calla)
  })
})

describe("Tu meta: venta mediana y grande", () => {
  it("dejar los dos vacíos no manda nada y termina el paso", async () => {
    await montar(RUTA_2)
    expect(texto()).toContain("se usan $500,00 y $2.000,00")
    continuar()
    await waitFor(() => expect(escrituras()).toEqual(["PATCH /puesta-en-marcha/meta"]))
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=empresa"))
  })

  it("manda los dos juntos", async () => {
    await montar(RUTA_2)
    escribir(mediana(), "1000")
    escribir(grande(), "5000")
    continuar()
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=empresa"))
    expect(generales()).toEqual([{ score_monto_medio: 1000, score_monto_alto: 5000 }])
  })

  it("vaciar los que había manda los dos en null", async () => {
    Object.assign(config, { score_monto_medio: 1000, score_monto_alto: 5000 })
    await montar(RUTA_2)
    escribir(mediana(), "")
    escribir(grande(), "")
    continuar()
    await waitFor(() => expect(generales()).toEqual([{ score_monto_medio: null, score_monto_alto: null }]))
  })

  it.each([
    ["solo la mediana", "900", "", grande, "los dos montos"],
    ["solo la grande", "", "900", mediana, "los dos montos"],
    ["la mediana mayor que la grande", "900", "800", mediana, "menor que la venta grande"],
    ["la mediana igual a la grande", "800", "800", mediana, "menor que la venta grande"],
    ["un monto dudoso", "100", "1.500", grande, "dos formas"],
  ])("con %s no se envía y enfoca el campo", async (_caso, medio, alto, campo, mensaje) => {
    await montar(RUTA_2)
    escribir(mediana(), medio)
    escribir(grande(), alto)
    continuar()
    await waitFor(() => expect(campo().getAttribute("aria-invalid")).toBe("true"))
    expect(document.activeElement).toBe(campo())
    expect(texto()).toContain(mensaje)
    expect(escrituras()).toEqual([])
  })

  it("fuera del dólar explica que sin ellos el tamaño no suma al puntaje", async () => {
    Object.assign(config, { pais: "CO", moneda: "COP" })
    await montar(RUTA_2)
    await waitFor(() => expect(texto()).toContain("el tamaño de la venta no suma al puntaje"))
    expect(texto()).not.toContain("500")
  })
})
