import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { AsistenteIA } from "@/components/cuenta/AsistenteIA"
import { ApiError } from "@/lib/api-client"
import { estadoIa, explicado, MIA } from "@/test/conexion-ia"
import { PRUEBA_JAPON, sinRegional, usarRegional } from "@/test/regional"

const apiFetch = vi.hoisted(() => vi.fn())
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiFetch,
}))
vi.mock("sonner", () => ({ toast }))

let leer: () => Promise<unknown>
let borrar: () => Promise<unknown>
const lecturas = () => apiFetch.mock.calls.filter(([ruta, init]) => ruta === "/conexion-ia" && !init?.method)
const borrados = () => apiFetch.mock.calls.filter(([, init]) => init?.method === "DELETE").map(([ruta]) => ruta)

function montar(administra = false) {
  return render(
    <MemoryRouter>
      <AsistenteIA administra={administra} />
    </MemoryRouter>,
  )
}
const titulo = () => screen.findByRole("heading", { name: "Tu asistente de IA" })
const texto = () => document.body.textContent ?? ""

beforeEach(() => {
  vi.clearAllMocks()
  leer = () => Promise.resolve(estadoIa())
  borrar = () => Promise.resolve(undefined)
  apiFetch.mockImplementation((_ruta: string, init?: RequestInit) => (init?.method === "DELETE" ? borrar() : leer()))
})
afterEach(() => sinRegional())

describe("encendida", () => {
  it("da la dirección, los pasos de cada programa, una pregunta para empezar y qué se comparte", async () => {
    montar()
    expect(await screen.findByText("https://api.ejemplo.com/mcp")).toBeTruthy()
    const claude = screen.getByText("Conectar Claude").closest("details")!
    const chatgpt = screen.getByText("Conectar ChatGPT").closest("details")!
    expect(claude.open).toBe(false)
    expect(claude.textContent).toContain("Agregar conector personalizado")
    expect(claude.textContent).toContain("Claude Team")
    expect(chatgpt.textContent).toContain("Añadir servidor MCP personalizado")
    expect(chatgpt.textContent).toContain("@")
    expect(within(claude).getByRole("link", { hidden: true }).getAttribute("href")).toBe("https://claude.ai")
    expect(within(chatgpt).getByRole("link", { hidden: true }).getAttribute("href")).toBe("https://chatgpt.com")
    expect(texto()).toContain("¿Cuáles son mis ventas en curso?")
    expect(texto()).toContain("pueden variar")
    expect(texto()).toContain("No se envían costos ni márgenes, ni los campos de correo y teléfono.")
    expect(texto()).toContain("Las notas del equipo sí se envían")
    expect(texto()).toContain(
      "Podrán consultar lo mismo que tú ves en prometIO: ventas, metas, actividades, contactos, empresas, cotizaciones y alertas. No podrán crear, cambiar ni borrar nada.",
    )
    expect(texto()).toContain("Una conexión que pasa 30 días sin usarse se cierra sola.")
    expect(chatgpt.textContent).toContain("prometIO solo le permite consultar")
  })

  it("copia la dirección", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText } }))
    try {
      montar()
      fireEvent.click(await screen.findByRole("button", { name: "Copiar" }))
      await screen.findByRole("button", { name: "Copiado" })
      expect(writeText).toHaveBeenCalledWith("https://api.ejemplo.com/mcp")
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("si el servidor dice que esta cuenta no puede, no ofrece los pasos", async () => {
    leer = () => Promise.resolve(estadoIa({ puede_conectar: false }))
    montar()
    await screen.findByText(/Tu cuenta no puede conectar un asistente/)
    expect(screen.queryByText("https://api.ejemplo.com/mcp")).toBeNull()
  })
})

describe("apagada", () => {
  beforeEach(() => {
    leer = () => Promise.resolve(estadoIa({ encendida: false }))
  })

  it("a quien administra le da el enlace para encenderla", async () => {
    montar(true)
    const enlace = await screen.findByRole("link", { name: "Encender en Conectores" })
    expect(enlace.getAttribute("href")).toBe("/configuracion/conectores")
    expect(screen.queryByRole("button", { name: "Copiar" })).toBeNull()
  })

  it("a ventas le dice a quién pedírselo", async () => {
    montar()
    await screen.findByText(/Pídele a quien administra que la encienda/)
    expect(screen.queryByRole("link")).toBeNull()
    expect(texto()).not.toContain("30 días")
  })

  it("las conexiones que ya tenía se ven en pausa y se pueden quitar", async () => {
    leer = () => Promise.resolve(estadoIa({ encendida: false, conexiones: [MIA] }))
    montar()
    expect(await screen.findByText("En pausa")).toBeTruthy()
    expect(texto()).toContain("Si pasan 30 días sin usarla, tendrás que conectar de nuevo.")
    expect(screen.getByRole("button", { name: "Desconectar Claude" })).toBeTruthy()
  })
})

describe("lectura", () => {
  it("con un servidor sin la ruta la sección no sale", async () => {
    leer = () => Promise.reject(new ApiError(404, "Not Found"))
    const { container } = montar()
    await waitFor(() => expect(container.textContent).toBe(""))
  })

  it("mientras lee, lo anuncia", async () => {
    leer = () => new Promise(() => {})
    montar()
    expect((await screen.findByRole("status")).textContent).toBe("Leyendo el estado…")
  })

  it("un 404 posterior no borra lo que ya se veía", async () => {
    leer = () => Promise.resolve(estadoIa({ conexiones: [MIA] }))
    montar()
    await screen.findByRole("button", { name: "Desconectar Claude" })
    leer = () => Promise.reject(new ApiError(404, "Not Found"))
    await act(async () => {
      fireEvent(document, new Event("visibilitychange"))
    })
    expect(lecturas()).toHaveLength(2)
    expect(screen.getByRole("button", { name: "Desconectar Claude" })).toBeTruthy()
  })

  it("si falla lo dice, sin texto técnico, y deja reintentar sin perder el foco", async () => {
    leer = () => Promise.reject(new TypeError("Failed to fetch"))
    montar()
    const boton = await screen.findByRole("button", { name: "Reintentar" })
    expect(texto()).toContain("Revisa tu conexión a internet")
    expect(texto()).not.toContain("Failed to fetch")
    leer = () => Promise.resolve(estadoIa())
    boton.focus()
    fireEvent.click(boton)
    await screen.findByText("https://api.ejemplo.com/mcp")
    expect(document.activeElement).toBe(await titulo())
  })

  it("al volver a la pestaña trae la conexión recién hecha; si esa lectura falla, no borra lo que se veía", async () => {
    montar()
    await screen.findByText("Conectar Claude")
    leer = () => Promise.resolve(estadoIa({ conexiones: [MIA] }))
    fireEvent(document, new Event("visibilitychange"))
    await screen.findByRole("button", { name: "Desconectar Claude" })
    leer = () => Promise.reject(new TypeError("Failed to fetch"))
    await act(async () => {
      fireEvent(document, new Event("visibilitychange"))
    })
    expect(lecturas()).toHaveLength(3)
    expect(screen.getByRole("button", { name: "Desconectar Claude" })).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull()
  })
})

describe("mis conexiones", () => {
  beforeEach(() => {
    leer = () => Promise.resolve(estadoIa({ conexiones: [MIA] }))
  })
  const abrir = async () => {
    const boton = await screen.findByRole("button", { name: "Desconectar Claude" })
    boton.focus()
    fireEvent.click(boton)
    return within(await screen.findByRole("dialog"))
  }

  it("dice desde cuándo y el último uso, con el día de la empresa", async () => {
    // Las 02:00 UTC del 28 son todavía el 27 en Ecuador y ya el 28 en Japón.
    montar()
    await screen.findByText(/27 dic/)
    expect(texto()).toContain("Todavía sin usar")
    usarRegional(PRUEBA_JAPON)
    await screen.findByText(/28 dic/)
  })

  it("pide confirmación, avisa qué pasa y cancelar no envía nada", async () => {
    montar()
    const dialogo = await abrir()
    expect(texto()).toContain("al instante")
    expect(texto()).toContain("no se borran")
    expect(document.activeElement).toBe(dialogo.getByRole("button", { name: "Cancelar" }))
    fireEvent.click(dialogo.getByRole("button", { name: "Cancelar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(borrados()).toEqual([])
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Desconectar Claude" }))
  })

  it("desconecta una sola vez, quita la fila y deja el foco en el título", async () => {
    let terminar = () => {}
    borrar = () => new Promise<void>((listo) => (terminar = listo))
    montar()
    const boton = (await abrir()).getByRole("button", { name: "Desconectar" })
    fireEvent.click(boton)
    fireEvent.click(boton)
    expect(borrados()).toEqual(["/conexion-ia/c1"])
    const cancelar = screen.getByRole("button", { name: "Cancelar" })
    expect(cancelar.getAttribute("aria-disabled")).toBe("true")
    expect(cancelar.className).toContain("aria-disabled:opacity-50")
    await act(async () => terminar())
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(screen.queryByRole("button", { name: "Desconectar Claude" })).toBeNull()
    expect(toast.success).toHaveBeenCalledWith("Claude desconectado.")
    expect(document.activeElement).toBe(await titulo())
  })

  it("si falla, el diálogo lo dice y la conexión sigue", async () => {
    borrar = () => Promise.reject(explicado(503, "No se pudo desconectar."))
    montar()
    const dialogo = await abrir()
    fireEvent.click(dialogo.getByRole("button", { name: "Desconectar" }))
    expect((await dialogo.findByRole("alert")).textContent).toBe("No se pudo desconectar.")
    fireEvent.click(dialogo.getByRole("button", { name: "Cancelar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(screen.getByRole("button", { name: "Desconectar Claude" })).toBeTruthy()
  })

  it("si ya estaba desconectada (404), queda como desconectada", async () => {
    borrar = () => Promise.reject(explicado(404, "No existe."))
    montar()
    fireEvent.click((await abrir()).getByRole("button", { name: "Desconectar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(screen.queryByRole("button", { name: "Desconectar Claude" })).toBeNull()
  })
})
