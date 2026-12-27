import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { BrowserRouter } from "react-router-dom"
import { toast } from "sonner"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { AppRoutes } from "@/App"
import { ThemeProvider } from "@/components/theme-provider"
import { ApiError } from "@/lib/api-client"
import { reiniciarPuestaEnMarcha } from "@/lib/puesta-en-marcha-store"
import { useAuthStore } from "@/store/auth-store"
import { estadoPuesta } from "@/test/puesta-en-marcha"
import { sinRegional } from "@/test/regional"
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

const ANTES = {
  uso: "listo", empresa: "listo", marca: "listo", modulos: "listo", servicios: "listo", precios: "listo", equipo: "listo",
} as const
const persona = (perfil_id: string, nombre: string, cambios: Fila = {}): Fila => ({
  perfil_id, nombre, equipo: "ventas", rol_ventas: "vendedor", activo: true, recibe_leads: false, leads_pausado_hasta: null,
  peso_reparto: 1, tope_pendientes: null, pendientes_actuales: 0, disponible: false, ...cambios,
})

let puesta: EstadoPuestaEnMarcha
let personas: Fila[]
let metodo: string
let config: Fila
/** Lo que falla, una vez, por «MÉTODO ruta». */
let fallos: Record<string, Error>
/** Lo que se espera antes de responder a un guardado de la configuración. */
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
/** Un rechazo con el motivo escrito por nuestro servidor. */
const explicado = (estado: number, motivo: string) => Object.assign(new ApiError(estado, motivo), { explicado: true })
const url = () => window.location.pathname + window.location.search
const continuar = () => {
  const boton = screen.getByRole("button", { name: "Guardar y continuar" })
  boton.focus()
  fireEvent.click(boton)
}
const persiste = (id: string) => enviados("PATCH", `/perfiles/${id}`)
const generales = () => enviados("PATCH", "/config/general")
const reparto = () => enviados("PATCH", "/config/asignacion-leads")
const confirmaciones = () => enviados("PATCH", "/puesta-en-marcha/leads")
const casilla = (name: string | RegExp) =>
  within(screen.getByRole("group", { name: "Quién los atiende" })).getByRole("checkbox", { name })
const marcada = (el: HTMLElement) => el.getAttribute("aria-checked") === "true"
const minutos = () => screen.getByLabelText<HTMLInputElement>("Tiempo para responder, en minutos")
const hora = (name: "Abres a las" | "Cierras a las") => screen.getByRole("combobox", { name })
async function elegirHora(name: "Abres a las" | "Cierras a las", opcion: string) {
  fireEvent.keyDown(hora(name), { key: "ArrowDown" })
  fireEvent.keyDown(await screen.findByRole("option", { name: opcion }), { key: "Enter" })
  await waitFor(() => expect(hora(name).textContent).toBe(opcion))
}

function abrir() {
  window.history.replaceState(null, "", "/puesta-en-marcha?paso=leads")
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
}
async function montar() {
  abrir()
  await screen.findByRole("heading", { level: 2, name: "Tus clientes nuevos" })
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
  puesta = estadoPuesta(ANTES)
  personas = [
    persona("p1", "Ana", { equipo: "administrativo", rol_ventas: null }),
    persona("p2", "Luz Mora", { recibe_leads: true, disponible: true }),
  ]
  metodo = "round_robin"
  config = { pais: "EC", moneda: "USD", nombre_impuesto: "IVA", lead_sla_minutos: 30, lead_horario_inicio: 8, lead_horario_fin: 18 }
  fallos = {}
  espera = Promise.resolve()
  apiFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    await new Promise((resolve) => setTimeout(resolve, DEMORA_MS))
    const cuerpo = (init?.body ? JSON.parse(String(init.body)) : {}) as Fila
    const clave = `${init?.method ?? "GET"} ${path}`
    const fallo = fallos[clave]
    if (fallo) {
      delete fallos[clave]
      throw fallo
    }
    if (path === "/config/general") {
      if (init?.method) {
        await espera
        config = { ...config, ...cuerpo }
      }
      return config
    }
    if (path === "/config/asignacion-leads") {
      metodo = (cuerpo.metodo_base as string | undefined) ?? metodo
      return { metodo_base: metodo, respaldo_perfil_id: null, reglas: [], personas }
    }
    if (path.startsWith("/perfiles/")) {
      personas = personas.map((p) => (path.endsWith(String(p.perfil_id)) ? { ...p, ...cuerpo } : p))
      return {}
    }
    if (path === "/puesta-en-marcha") return puesta
    if (path === "/puesta-en-marcha/leads") {
      puesta = estadoPuesta({ ...ANTES, leads: "listo" })
      return puesta
    }
    return []
  })
})

afterEach(() => vi.restoreAllMocks())

describe("Tus clientes nuevos", () => {
  it("muestra lo guardado y, sin cambios, solo confirma el paso", async () => {
    metodo = "carga_trabajo"
    await montar()
    expect([marcada(casilla("Ana (tú)")), marcada(casilla("Luz Mora"))]).toEqual([false, true])
    expect(marcada(screen.getByRole("radio", { name: "A quien tenga menos ventas abiertas" }))).toBe(true)
    expect([minutos().value, hora("Abres a las").textContent, hora("Cierras a las").textContent]).toEqual(["30", "8:00", "18:00"])
    continuar()
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=proceso"))
    expect(escrituras()).toEqual(["PATCH /puesta-en-marcha/leads"])
  })

  it("manda solo lo que cambió, y primero a quien empieza a recibir", async () => {
    await montar()
    fireEvent.click(casilla("Luz Mora"))
    fireEvent.click(casilla("Ana (tú)"))
    fireEvent.click(screen.getByRole("radio", { name: "A quien tenga menos ventas abiertas" }))
    fireEvent.change(minutos(), { target: { value: "15" } })
    await elegirHora("Cierras a las", "17:00")
    // Nada se guarda hasta continuar.
    expect(escrituras()).toEqual([])
    continuar()
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=proceso"))
    expect(escrituras()).toEqual([
      "PATCH /perfiles/p1",
      "PATCH /perfiles/p2",
      "PATCH /config/asignacion-leads",
      "PATCH /config/general",
      "PATCH /puesta-en-marcha/leads",
    ])
    expect([persiste("p1"), persiste("p2")]).toEqual([[{ recibe_leads: true }], [{ recibe_leads: false }]])
    expect(reparto()).toEqual([{ metodo_base: "carga_trabajo" }])
    expect(generales()).toEqual([{ lead_sla_minutos: 15, lead_horario_fin: 17 }])
  })

  it("si nadie recibe no continúa, lo explica y enfoca la primera casilla", async () => {
    await montar()
    fireEvent.click(casilla("Luz Mora"))
    continuar()
    expect((await screen.findByRole("alert")).textContent).toBe("Marca al menos a una persona, o nadie atenderá a tus clientes nuevos.")
    expect(document.activeElement).toBe(casilla("Ana (tú)"))
    expect(escrituras()).toEqual([])
    fireEvent.click(casilla("Ana (tú)"))
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it.each([["18:00"], ["19:00"]])("si abre a las %s y cierra a las 18:00 no se envía", async (inicio) => {
    await montar()
    await elegirHora("Abres a las", inicio)
    continuar()
    expect((await screen.findByRole("alert")).textContent).toBe("La hora de inicio tiene que ser anterior a la de fin.")
    expect(document.activeElement).toBe(hora("Abres a las"))
    expect(hora("Abres a las").getAttribute("aria-invalid")).toBe("true")
    expect(escrituras()).toEqual([])
  })

  it.each(["", "0", "2.5", "-3", "1e3", "7201", "99999999999"])("con «%s» minutos no se envía", async (valor) => {
    await montar()
    fireEvent.change(minutos(), { target: { value: valor } })
    continuar()
    expect((await screen.findByRole("alert")).textContent).toBe("Tiene que ser un número entero desde 1 hasta 7200.")
    expect(document.activeElement).toBe(minutos())
    expect(escrituras()).toEqual([])
  })

  it("si falla a la mitad se queda, y al repetir no vuelve a mandar lo guardado", async () => {
    fallos["PATCH /config/general"] = new ApiError(500, "Error interno")
    await montar()
    fireEvent.click(casilla("Ana (tú)"))
    fireEvent.change(minutos(), { target: { value: "15" } })
    continuar()
    expect((await screen.findByRole("alert")).textContent).toBe("Error interno")
    expect(confirmaciones()).toEqual([])
    expect(minutos().value).toBe("15")
    continuar()
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=proceso"))
    expect(persiste("p1")).toHaveLength(1)
    expect(generales()).toEqual([{ lead_sla_minutos: 15 }, { lead_sla_minutos: 15 }])
  })

  it("si falla una persona dice cuál, no apaga a nadie y al repetir solo viaja lo que falta", async () => {
    personas.push(persona("p3", "Beto"))
    fallos["PATCH /perfiles/p3"] = new TypeError("Failed to fetch")
    await montar()
    fireEvent.click(casilla("Luz Mora"))
    fireEvent.click(casilla("Ana (tú)"))
    fireEvent.click(casilla("Beto"))
    continuar()
    expect((await screen.findByRole("alert")).textContent).toBe(
      "No pudimos guardar a Beto. Lo demás que ya se guardó no se repite. Continúa otra vez.",
    )
    expect(escrituras()).toEqual(["PATCH /perfiles/p1", "PATCH /perfiles/p3"])
    continuar()
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=proceso"))
    expect(escrituras().slice(2)).toEqual(["PATCH /perfiles/p3", "PATCH /perfiles/p2", "PATCH /puesta-en-marcha/leads"])
  })

  it.each([
    [explicado(422, "Solo los equipos ventas y administrativo pueden recibir leads"), "Solo los equipos ventas y administrativo pueden recibir leads."],
    [explicado(409, "Recarga primero."), "Recarga primero."],
  ])("si el servidor rechaza a una persona, dice el motivo junto a su nombre", async (error, motivo) => {
    fallos["PATCH /perfiles/p1"] = error
    await montar()
    fireEvent.click(casilla("Ana (tú)"))
    continuar()
    expect((await screen.findByRole("alert")).textContent).toBe(
      `No pudimos guardar a Ana: ${motivo} Lo demás que ya se guardó no se repite.`,
    )
    expect(confirmaciones()).toEqual([])
  })

  it.each([
    new ApiError(500, "Error interno"),
    new ApiError(400, "No se pudo completar la petición."),
    // Lo que queda de un cuerpo sin JSON y de una lista de validación.
    new ApiError(404, "Not Found"),
    new ApiError(422, "Unprocessable Entity"),
    new ApiError(422, "Input should be a valid boolean, unable to interpret input Field required"),
    // La palabra suelta «de» no basta para darlo por escrito por nosotros.
    new ApiError(422, "Value error, de facto"),
    new ApiError(400, ""),
    new ApiError(429, "Too many", 20, "Hiciste muchas solicitudes seguidas. Prueba de nuevo en 20 s."),
  ])(
    "sin un motivo legible del servidor, pide continuar otra vez",
    async (error) => {
      fallos["PATCH /perfiles/p1"] = error
      await montar()
      fireEvent.click(casilla("Ana (tú)"))
      continuar()
      expect((await screen.findByRole("alert")).textContent).toBe(
        "No pudimos guardar a Ana. Lo demás que ya se guardó no se repite. Continúa otra vez.",
      )
    },
  )

  it("lo que se cambia mientras guarda no se pierde: se queda y lo dice", async () => {
    let responder = () => {}
    espera = new Promise((resolve) => (responder = resolve))
    await montar()
    fireEvent.change(minutos(), { target: { value: "15" } })
    continuar()
    await waitFor(() => expect(generales()).toHaveLength(1))
    fireEvent.change(minutos(), { target: { value: "20" } })
    await act(async () => responder())
    expect((await screen.findByRole("alert")).textContent).toContain("Cambiaste algo mientras se guardaba")
    expect([minutos().value, url()]).toEqual(["20", "/puesta-en-marcha?paso=leads"])
    expect(confirmaciones()).toEqual([])
    continuar()
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=proceso"))
    expect(generales()).toEqual([{ lead_sla_minutos: 15 }, { lead_sla_minutos: 20 }])
  })

  it("si falla cuando la persona ya salió, se avisa aparte", async () => {
    const aviso = vi.spyOn(toast, "error")
    let fallar = () => {}
    espera = new Promise((_, reject) => (fallar = () => reject(new ApiError(500, "Error interno"))))
    await montar()
    fireEvent.change(minutos(), { target: { value: "15" } })
    continuar()
    await waitFor(() => expect(generales()).toHaveLength(1))
    window.history.replaceState(window.history.state, "", "/")
    await act(async () => fallar())
    await waitFor(() => expect(aviso).toHaveBeenCalledWith("Tus clientes nuevos: Error interno"))
  })

  it("no ofrece a quien está desactivado y dice quién está en pausa", async () => {
    personas = [
      persona("p2", "Luz Mora", { recibe_leads: true, leads_pausado_hasta: "2099-01-15" }),
      persona("p3", "Beto", { activo: false, recibe_leads: true }),
    ]
    await montar()
    expect(screen.queryByRole("checkbox", { name: "Beto" })).toBeNull()
    expect(screen.getByText(/En pausa hasta el/)).toBeTruthy()
  })

  it("al marcar a alguien que no recibía, dice si está en pausa o llegó a su tope", async () => {
    personas.push(
      persona("p3", "Beto", { leads_pausado_hasta: "2099-01-15" }),
      persona("p4", "Caro", { tope_pendientes: 2, pendientes_actuales: 2 }),
      persona("p5", "Dani", { leads_pausado_hasta: "2020-01-15" }),
    )
    await montar()
    expect(screen.queryByText(/En pausa|tope/)).toBeNull()
    for (const nombre of ["Beto", "Caro", "Dani"]) fireEvent.click(casilla(nombre))
    expect(screen.getAllByText(/En pausa hasta el/)).toHaveLength(1)
    expect(screen.getAllByText(/Llegó a su tope/)).toHaveLength(1)
    expect(screen.queryByText(/No disponible/)).toBeNull()
  })

  it("dice para qué más cuenta el horario, sin jerga y sin otro formulario dentro", async () => {
    await montar()
    const texto = document.querySelector("main form")?.textContent ?? ""
    expect(texto).toContain("resumen diario")
    expect(texto).toContain("horas hábiles")
    expect(texto).not.toMatch(/\bleads?\b|\bSLA\b|round robin/i)
    expect(document.querySelector("form form")).toBeNull()
  })

  it("si no se puede leer lo guardado, no ofrece guardar encima", async () => {
    fallos["GET /config/asignacion-leads"] = new TypeError("Failed to fetch")
    abrir()
    const reintentar = await screen.findByRole("button", { name: "Reintentar" })
    expect(screen.queryByRole("button", { name: "Guardar y continuar" })).toBeNull()
    fireEvent.click(reintentar)
    await screen.findByRole("heading", { level: 2, name: "Tus clientes nuevos" })
    expect([marcada(casilla("Ana (tú)")), marcada(casilla("Luz Mora"))]).toEqual([false, true])
    expect([minutos().value, hora("Abres a las").textContent, hora("Cierras a las").textContent]).toEqual(["30", "8:00", "18:00"])
  })
})
