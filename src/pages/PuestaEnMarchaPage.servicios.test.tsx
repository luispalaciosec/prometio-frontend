import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { BrowserRouter } from "react-router-dom"
import { toast } from "sonner"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { AppRoutes } from "@/App"
import { ThemeProvider } from "@/components/theme-provider"
import { ApiError } from "@/lib/api-client"
import { reiniciarPilares } from "@/lib/pilares-store"
import { reiniciarPuestaEnMarcha } from "@/lib/puesta-en-marcha-store"
import { reiniciarUsaPilares } from "@/lib/usa-pilares-store"
import { useAuthStore } from "@/store/auth-store"
import { estadoPuesta } from "@/test/puesta-en-marcha"
import { sinRegional } from "@/test/regional"
import type { Perfil } from "@/types/perfil"
import type { EstadoPuestaEnMarcha, RespuestasUso, ServicioSugerido } from "@/types/puesta-en-marcha"

const apiFetch = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiFetch,
}))

type Fila = Record<string, unknown>

let puesta: EstadoPuestaEnMarcha
let usaPilares: boolean
let pilares: Fila[]
let servicios: Fila[]
let categorias: Fila[]
/** Lo que responde la IA. */
let ia: () => Promise<{ servicios: ServicioSugerido[] }>
/** Nombres cuyo alta falla y cuántas activaciones fallan todavía. */
let altasQueFallan: Set<string>
let activacionesQueFallan: number

const respuestas = (cobro: RespuestasUso["cobro"]): RespuestasUso => ({
  equipo: "solo", cobro, proveedores: false, clientes: ["empresas"], origen: ["web"],
})
const sugerido = (nombre: string, cambios: Partial<ServicioSugerido> = {}): ServicioSugerido => ({
  nombre, descripcion: null, categoria: "Muebles", modelo_cobro: "fee_fijo", unidad: null, unidad_plural: null, ...cambios,
})
const enviados = (metodo: string, ruta: string) =>
  apiFetch.mock.calls
    .filter(([path, init]) => path === ruta && (init as RequestInit | undefined)?.method === metodo)
    .map(([, init]) => JSON.parse(String((init as RequestInit).body ?? "null")) as Fila)
const escrituras = () =>
  apiFetch.mock.calls.filter(([path, init]) =>
    (init as RequestInit | undefined)?.method && path !== "/puesta-en-marcha/sugerir-servicios")
const url = () => window.location.pathname + window.location.search
const boton = (name: string | RegExp) => screen.getByRole("button", { name })
const pulsar = (name: string | RegExp) => fireEvent.click(boton(name))
const escribir = (campo: HTMLElement, value: string) => fireEvent.change(campo, { target: { value } })
const nombres = () => screen.queryAllByLabelText("Nombre").map((el) => (el as HTMLInputElement).value)
const tusServicios = () => screen.getByRole("region", { name: "Tus servicios" })
const listo = () => screen.findByRole("heading", { level: 2, name: "Qué vendes" })

async function montar() {
  window.history.replaceState(null, "", "/puesta-en-marcha?paso=servicios")
  useAuthStore.setState({
    session: { user: { id: "p1" } } as never,
    user: { id: "p1" } as never,
    perfil: {
      id: "p1", organizacion_id: "org-1", equipo: "administrativo", nombre_completo: "Ana", email: "a@x.com", rol_ventas: null,
    } as Perfil,
    loading: false,
  })
  render(
    <ThemeProvider defaultTheme="light" storageKey="test-theme">
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </ThemeProvider>,
  )
  await listo()
}

async function proponer() {
  pulsar("Proponer con IA")
  await waitFor(() => expect(nombres().length).toBeGreaterThan(0))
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
  reiniciarPilares()
  reiniciarUsaPilares()
  reiniciarPuestaEnMarcha()
  puesta = estadoPuesta({ uso: "listo", empresa: "listo", marca: "listo", modulos: "listo" }, { respuestas: respuestas(["proyecto"]) })
  usaPilares = false
  pilares = []
  servicios = []
  categorias = []
  altasQueFallan = new Set()
  activacionesQueFallan = 0
  ia = async () => ({ servicios: [sugerido("Mesas"), sugerido("Sillas")] })
  apiFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    const cuerpo = (init?.body ? JSON.parse(String(init.body)) : {}) as Fila
    if (path === "/config/general") return { pais: "EC", moneda: "USD", nombre_impuesto: "IVA", usa_pilares: usaPilares }
    if (path === "/config/pilares") return pilares
    if (path === "/puesta-en-marcha/sugerir-servicios") return ia()
    if (path === "/config/categorias-servicio") {
      if (init?.method !== "POST") return [...categorias]
      const nueva = { id: `c${categorias.length + 1}`, organizacion_id: "org-1", pilar: null, ...cuerpo }
      categorias.push(nueva)
      return nueva
    }
    if (path === "/servicios") {
      if (init?.method !== "POST") return [...servicios]
      if (altasQueFallan.has(String(cuerpo.nombre))) throw new ApiError(503, `Falló ${String(cuerpo.nombre)}.`)
      const nuevo = { id: `s${servicios.length + 1}`, ...cuerpo, estado: "borrador" }
      servicios.push(nuevo)
      return nuevo
    }
    if (path.startsWith("/servicios/")) {
      if (cuerpo.estado === "activo" && activacionesQueFallan-- > 0) throw new ApiError(503, "No se pudo activar.")
      const i = servicios.findIndex((s) => s.id === path.split("/")[2])
      return (servicios[i] = { ...servicios[i], ...cuerpo })
    }
    if (path === "/puesta-en-marcha") return puesta
    if (path === "/puesta-en-marcha/servicios") {
      const estados = Object.fromEntries(puesta.pasos.map((p) => [p.clave, p.estado]))
      return (puesta = estadoPuesta({ ...estados, servicios: servicios.some((s) => s.estado === "activo") ? "listo" : "pendiente" }))
    }
    return []
  })
})

describe("Qué vendes", () => {
  it("nada se guarda antes de aceptar la propuesta; al aceptar, cada servicio se crea y se activa", async () => {
    await montar()
    await proponer()
    expect(nombres()).toEqual(["Mesas", "Sillas"])
    expect(escrituras()).toEqual([])
    pulsar("Agregar estos servicios")
    expect(await within(tusServicios()).findByText("Sillas")).toBeTruthy()
    expect(servicios.map((s) => [s.nombre, s.estado])).toEqual([["Mesas", "activo"], ["Sillas", "activo"]])
    expect(nombres()).toEqual([])
    // Las dos traían la misma categoría nueva.
    expect(categorias.map((c) => c.nombre)).toEqual(["Muebles"])
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Tus servicios" })))
    pulsar("Continuar")
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=precios"))
  })

  it("si falla al activar y se reintenta, no lo crea dos veces", async () => {
    activacionesQueFallan = 1
    await montar()
    pulsar("Agregar a mano")
    escribir(screen.getByLabelText("Nombre"), "Mesas")
    pulsar("Agregar este servicio")
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo activar.")
    // Se está agregando abajo: no sale además como borrador.
    expect(within(tusServicios()).queryByText("Mesas")).toBeNull()
    pulsar("Agregar este servicio")
    expect(await within(tusServicios()).findByText("Mesas")).toBeTruthy()
    expect(enviados("POST", "/servicios")).toHaveLength(1)
    expect(servicios).toHaveLength(1)
  })

  it("si unos se guardan y otros no, quedan solo los que fallaron, con su error y lo escrito", async () => {
    altasQueFallan.add("Mesas")
    await montar()
    await proponer()
    escribir(screen.getAllByLabelText(/^Precio/)[0], "300")
    pulsar("Agregar estos servicios")
    expect((await screen.findByRole("alert")).textContent).toContain("Falló Mesas.")
    expect(nombres()).toEqual(["Mesas"])
    expect((screen.getByLabelText(/^Precio/) as HTMLInputElement).value).toBe("300")
    expect(within(tusServicios()).getByText("Sillas")).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Nombre")))
  })

  it("mientras la IA propone lo dice, se puede agregar a mano y no se pierde lo escrito", async () => {
    let responder!: (r: { servicios: ServicioSugerido[] }) => void
    ia = () => new Promise((resolve) => (responder = resolve))
    await montar()
    pulsar("Proponer con IA")
    expect(await screen.findByText(/Puede tardar un minuto/)).toBeTruthy()
    pulsar("Agregar a mano")
    escribir(screen.getByLabelText("Nombre"), "mésas")
    await act(async () => responder({ servicios: [sugerido("Mesas"), sugerido("Sillas")] }))
    // «Mesas» ya se escribió a mano: no se repite.
    expect(nombres()).toEqual(["mésas", "Sillas"])
    expect(screen.queryByText(/Puede tardar un minuto/)).toBeNull()
  })

  it("si la propuesta llega cuando ya se agregó uno, no lo repite ni toca lo guardado", async () => {
    let responder!: (r: { servicios: ServicioSugerido[] }) => void
    ia = () => new Promise((resolve) => (responder = resolve))
    await montar()
    pulsar("Proponer con IA")
    pulsar("Agregar a mano")
    escribir(screen.getByLabelText("Nombre"), "Mesas")
    pulsar("Agregar este servicio")
    expect(await within(tusServicios()).findByText("Mesas")).toBeTruthy()
    await act(async () => responder({ servicios: [sugerido("Mesas"), sugerido("Sillas")] }))
    expect(nombres()).toEqual(["Sillas"])
    expect(enviados("POST", "/servicios")).toHaveLength(1)
  })

  it.each([
    [502, "La IA no pudo proponer servicios. Agrégalos a mano."],
    [429, "Hiciste muchas solicitudes seguidas. Espera un momento y prueba de nuevo."],
  ])("si la IA responde %i, avisa y deja el formulario a mano listo", async (estado, mensaje) => {
    ia = () => Promise.reject(new ApiError(estado, mensaje))
    await montar()
    pulsar("Proponer con IA")
    expect((await screen.findByRole("alert")).textContent).toBe(mensaje)
    expect(nombres()).toEqual([""])
  })

  it("«por unidad» sin precio lo explica, enfoca el campo y no guarda", async () => {
    puesta = { ...puesta, respuestas: respuestas(["unidad"]) }
    await montar()
    pulsar("Agregar a mano")
    escribir(screen.getByLabelText("Nombre"), "Sillas")
    escribir(screen.getByLabelText("Unidad"), "silla")
    expect((screen.getByLabelText("Plural") as HTMLInputElement).value).toBe("sillas")
    pulsar("Agregar este servicio")
    expect(await screen.findByText("Escribe el precio por unidad.")).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByLabelText(/^Precio/))
    expect(escrituras()).toEqual([])
  })

  it("con pilares, exige elegir uno", async () => {
    usaPilares = true
    pilares = [{ id: "1", clave: "obra", nombre: "Obra", orden: 1, activo: true }]
    await montar()
    pulsar("Agregar a mano")
    escribir(screen.getByLabelText("Nombre"), "Mesas")
    escribir(screen.getByLabelText("Categoría (opcional)"), "Muebles")
    const pilar = await screen.findByRole("combobox", { name: "Pilar" })
    pulsar("Agregar este servicio")
    expect(await screen.findByText("Elige un pilar.")).toBeTruthy()
    expect(document.activeElement).toBe(pilar)
    expect(escrituras()).toEqual([])
    fireEvent.pointerDown(pilar, { button: 0, ctrlKey: false, pointerType: "mouse" })
    fireEvent.click(await screen.findByRole("option", { name: "Obra" }))
    pulsar("Agregar este servicio")
    await waitFor(() => expect(servicios[0]).toMatchObject({ pilar: "obra", estado: "activo" }))
    expect(categorias[0]).toMatchObject({ nombre: "Muebles", pilar: "obra" })
  })

  it("si usa pilares y no tiene ninguno, enlaza a donde se crean y no lo exige", async () => {
    usaPilares = true
    await montar()
    const enlace = await screen.findByRole("link", { name: "Crear pilares" })
    expect(enlace.getAttribute("href")).toBe("/configuracion/servicios/categorias")
    pulsar("Agregar a mano")
    expect(screen.queryByRole("combobox", { name: "Pilar" })).toBeNull()
    escribir(screen.getByLabelText("Nombre"), "Mesas")
    pulsar("Agregar este servicio")
    await waitFor(() => expect(servicios[0]).toMatchObject({ estado: "activo" }))
  })

  it("salir con propuestas sin guardar pide confirmación; una fila vacía no", async () => {
    await montar()
    pulsar("Agregar a mano")
    pulsar("Lo hago después")
    await waitFor(() => expect(enviados("PATCH", "/puesta-en-marcha/servicios")).toEqual([{ estado: "despues" }]))
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("salir con propuestas sin guardar pide confirmación", async () => {
    await montar()
    await proponer()
    pulsar("Lo hago después")
    expect(await screen.findByRole("dialog", { name: "¿Salir sin guardar?" })).toBeTruthy()
    expect(escrituras()).toEqual([])
  })

  it("no continúa con servicios sin agregar: lo dice y lleva al botón", async () => {
    await montar()
    await proponer()
    pulsar("Continuar")
    expect((await screen.findByRole("alert")).textContent).toMatch(/sin agregar/)
    expect(document.activeElement).toBe(boton("Agregar estos servicios"))
    expect(escrituras()).toEqual([])
  })

  it("quitar una propuesta la saca de la lista y el foco no se pierde", async () => {
    await montar()
    await proponer()
    pulsar("Quitar Mesas")
    expect(nombres()).toEqual(["Sillas"])
    expect(document.activeElement).toBe(boton("Quitar Sillas"))
    pulsar("Quitar Sillas")
    expect(document.activeElement).toBe(boton("Agregar a mano"))
  })

  it("Enter en un campo no envía el paso", async () => {
    await montar()
    pulsar("Agregar a mano")
    expect(fireEvent.keyDown(screen.getByLabelText("Nombre"), { key: "Enter" })).toBe(false)
  })

  it("muestra los activos y borradores, no los archivados, y activa un borrador", async () => {
    const base = { modelo_cobro: "por_hora", categoria_nombre: null, precio_base_cliente: null }
    servicios = [
      { ...base, id: "a", nombre: "Asesoría", estado: "activo" },
      { ...base, id: "b", nombre: "Bancas", estado: "borrador" },
      { ...base, id: "c", nombre: "Cunas", estado: "archivado" },
    ]
    await montar()
    expect(within(tusServicios()).getAllByRole("listitem")).toHaveLength(2)
    pulsar("Activar Bancas")
    await waitFor(() => expect(screen.queryByRole("button", { name: "Activar Bancas" })).toBeNull())
    expect(enviados("PATCH", "/servicios/b")).toEqual([{ estado: "activo" }])
  })

  it("si se va mientras guarda, lo que falle sale como aviso y no sigue con los demás", async () => {
    const aviso = vi.spyOn(toast, "error")
    let fallar!: () => void
    const normal = apiFetch.getMockImplementation()!
    apiFetch.mockImplementation((path: string, init?: RequestInit) =>
      path === "/servicios" && init?.method === "POST"
        ? new Promise((_, reject) => (fallar = () => reject(new ApiError(503, "Sin servicio."))))
        : normal(path, init),
    )
    await montar()
    await proponer()
    pulsar("Agregar estos servicios")
    await waitFor(() => expect(enviados("POST", "/servicios")).toHaveLength(1))
    pulsar("Lo hago después")
    fireEvent.click(await screen.findByRole("button", { name: "Salir sin guardar" }))
    await waitFor(() => expect(url()).not.toContain("paso=servicios"))
    await act(async () => fallar())
    await waitFor(() => expect(aviso).toHaveBeenCalledWith("Mesas: Sin servicio."))
    expect(enviados("POST", "/servicios")).toHaveLength(1)
  })
})
