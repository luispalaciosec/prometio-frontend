import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/lib/api-client"
import { ConectoresPage } from "@/pages/ConectoresPage"
import { DE_ANA, DE_LUIS, estadoIa, explicado } from "@/test/conexion-ia"

const apiFetch = vi.hoisted(() => vi.fn())
const updateParametrosGenerales = vi.hoisted(() => vi.fn())
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiFetch,
}))
vi.mock("@/lib/config-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/config-api")>()),
  updateParametrosGenerales,
}))
vi.mock("sonner", () => ({ toast }))

let leer: () => Promise<unknown>
let guardar: () => Promise<unknown>
const guardados = () => updateParametrosGenerales.mock.calls.map(([cambios]) => cambios)
const borrados = () => apiFetch.mock.calls.filter(([, init]) => init?.method === "DELETE").map(([ruta]) => ruta)

const montar = () =>
  render(
    <MemoryRouter>
      <ConectoresPage />
    </MemoryRouter>,
  )
const interruptor = () => screen.findByRole("switch", { name: "Permitir que el equipo conecte Claude o ChatGPT" })
const marcado = async () => (await interruptor()).getAttribute("aria-checked")
const texto = () => document.body.textContent ?? ""

async function pulsarInterruptor() {
  const control = await interruptor()
  control.focus()
  fireEvent.click(control)
  return within(await screen.findByRole("dialog"))
}

beforeEach(() => {
  vi.clearAllMocks()
  leer = () => Promise.resolve(estadoIa({ encendida: false }))
  guardar = () => Promise.resolve({})
  updateParametrosGenerales.mockImplementation(() => guardar())
  apiFetch.mockImplementation((_ruta: string, init?: RequestInit) =>
    init?.method === "DELETE" ? Promise.resolve(undefined) : leer(),
  )
})

describe("el interruptor", () => {
  it("encender explica qué se consulta, qué no y a quién se envía, y solo guarda al confirmar", async () => {
    montar()
    expect(await marcado()).toBe("false")
    expect(texto()).toContain("Permite que el equipo pregunte por sus ventas desde Claude o ChatGPT.")
    const dialogo = await pulsarInterruptor()
    const aviso = screen.getByRole("dialog").textContent ?? ""
    for (const parte of [
      "ventas, metas, actividades, contactos, empresas, cotizaciones y alertas",
      "No se envían costos ni márgenes, ni los campos de correo y teléfono.",
      "Las notas del equipo sí se envían",
      "Anthropic",
      "OpenAI",
    ]) {
      expect(aviso).toContain(parte)
    }
    expect(guardados()).toEqual([])
    leer = () => Promise.resolve(estadoIa({ encendida: true }))
    fireEvent.click(dialogo.getByRole("button", { name: "Permitir" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(guardados()).toEqual([{ conexion_ia: true }])
    expect(await marcado()).toBe("true")
    expect(document.activeElement).toBe(await interruptor())
  })

  it("cancelar no cambia nada", async () => {
    montar()
    fireEvent.click((await pulsarInterruptor()).getByRole("button", { name: "Cancelar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(guardados()).toEqual([])
    expect(await marcado()).toBe("false")
  })

  it("si no se puede guardar, muestra el motivo y queda como estaba", async () => {
    guardar = () => Promise.reject(explicado(409, "Falta aplicar la migración 0119."))
    montar()
    const dialogo = await pulsarInterruptor()
    fireEvent.click(dialogo.getByRole("button", { name: "Permitir" }))
    expect((await dialogo.findByRole("alert")).textContent).toBe("Falta aplicar la migración 0119.")
    fireEvent.click(dialogo.getByRole("button", { name: "Cancelar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(await marcado()).toBe("false")
  })

  it.each([
    ["sin respuesta", () => new DOMException("signal timed out", "TimeoutError")],
    ["con un 500", () => explicado(500, "Error interno")],
  ])("%s no se sabe si se guardó: lo dice, vuelve a leer y deja salir", async (_caso, error) => {
    const plazo = vi.spyOn(AbortSignal, "timeout")
    guardar = () => Promise.reject(error())
    montar()
    const dialogo = await pulsarInterruptor()
    plazo.mockClear()
    // El servidor sí lo guardó: la lectura siguiente trae el estado real.
    leer = () => Promise.resolve(estadoIa({ encendida: true }))
    fireEvent.click(dialogo.getByRole("button", { name: "Permitir" }))
    expect((await dialogo.findByRole("alert")).textContent).toBe("No pudimos confirmar el cambio. Puede que sí se haya guardado: cierra esta ventana y mira cómo quedó el interruptor.")
    expect(plazo.mock.calls[0]).toEqual([20_000])
    expect(updateParametrosGenerales.mock.calls[0][1]).toBe(plazo.mock.results[0].value)
    plazo.mockRestore()
    fireEvent.click(dialogo.getByRole("button", { name: "Cancelar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(await marcado()).toBe("true")
  })

  it("dice el alcance exacto", async () => {
    montar()
    await interruptor()
    expect(texto()).toContain("prometIO: ventas, metas, actividades, contactos, empresas, cotizaciones y alertas. No podrá crear, cambiar ni borrar nada.")
  })

  it("apagar dice que las conexiones se pausan; dos clics envían una vez", async () => {
    leer = () => Promise.resolve(estadoIa({ conexiones: [DE_ANA] }))
    let terminar = () => {}
    guardar = () => new Promise<void>((listo) => (terminar = listo))
    montar()
    const dialogo = await pulsarInterruptor()
    expect(screen.getByRole("dialog").textContent).toContain(
      "Las conexiones quedan en pausa y vuelven a funcionar si la enciendes de nuevo. Las que pasen 30 días sin usarse se cierran, y esas personas tendrán que conectar otra vez.",
    )
    const boton = dialogo.getByRole("button", { name: "Apagar" })
    fireEvent.click(boton)
    fireEvent.click(boton)
    expect(guardados()).toEqual([{ conexion_ia: false }])
    leer = () => Promise.resolve(estadoIa({ encendida: false, conexiones: [DE_ANA] }))
    await act(async () => terminar())
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(await marcado()).toBe("false")
    expect(screen.getByText("En pausa")).toBeTruthy()
  })
})

describe("las conexiones del equipo", () => {
  it("muestra de quién es cada una y desconecta la elegida", async () => {
    leer = () => Promise.resolve(estadoIa({ conexiones: [DE_ANA, DE_LUIS] }))
    montar()
    expect(await screen.findByText("Ana Pérez")).toBeTruthy()
    expect(apiFetch.mock.calls[0][0]).toBe("/conexion-ia/todas")
    fireEvent.click(screen.getByRole("button", { name: "Desconectar ChatGPT de Luis Mora" }))
    const dialogo = within(await screen.findByRole("dialog"))
    expect(screen.getByRole("dialog").textContent).toContain("Luis Mora")
    fireEvent.click(dialogo.getByRole("button", { name: "Desconectar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(borrados()).toEqual(["/conexion-ia/c2"])
    expect(screen.queryByText("Luis Mora")).toBeNull()
    expect(screen.getByText("Ana Pérez")).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Conexiones del equipo" }))
  })

  it("sin ninguna, lo dice", async () => {
    leer = () => Promise.resolve(estadoIa())
    montar()
    await screen.findByText("Nadie ha conectado su asistente")
    expect(screen.getByRole("link", { name: "Mi cuenta" }).getAttribute("href")).toBe("/cuenta")
  })
})

describe("lectura", () => {
  it("con un servidor sin la ruta no sale el interruptor", async () => {
    leer = () => Promise.reject(new ApiError(404, "Not Found"))
    montar()
    await screen.findByText("Todavía no está disponible")
    expect(screen.queryByRole("switch")).toBeNull()
  })

  it("si falla, deja reintentar", async () => {
    leer = () => Promise.reject(new TypeError("Failed to fetch"))
    montar()
    const boton = await screen.findByRole("button", { name: "Reintentar" })
    leer = () => Promise.resolve(estadoIa())
    boton.focus()
    fireEvent.click(boton)
    const titulo = screen.getByRole("heading", { name: "Conectores" })
    expect(document.activeElement).toBe(titulo)
    await interruptor()
    expect(document.activeElement).toBe(titulo)
  })

  it("ya no quedan las instrucciones del archivo ni del código de sesión", async () => {
    montar()
    await interruptor()
    expect(texto()).not.toMatch(/JSON|token|stdio|MCP|Claude Desktop|Próximamente/i)
  })
})
