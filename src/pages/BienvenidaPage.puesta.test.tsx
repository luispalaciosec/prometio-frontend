import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { reiniciarPuestaEnMarcha, setPuestaEnMarcha } from "@/lib/puesta-en-marcha-store"
import { BienvenidaPage } from "@/pages/BienvenidaPage"
import { useAuthStore } from "@/store/auth-store"
import { esperarConfiguracion } from "@/test/modulos"
import { estadoPuesta, puestaInactiva, todoListo } from "@/test/puesta-en-marcha"
import type { EstadoPuestaEnMarcha } from "@/types/puesta-en-marcha"
import type { Perfil } from "@/types/perfil"

const apiFetch = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiFetch,
}))
vi.mock("@/components/bienvenida/SugerenciasCard", () => ({ SugerenciasCard: () => null }))

beforeAll(() => {
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never
})

const lecturas = () => apiFetch.mock.calls.filter(([path]) => path === "/puesta-en-marcha")

async function montar(datos: EstadoPuestaEnMarcha, equipo: Perfil["equipo"] = "administrativo") {
  apiFetch.mockImplementation((path: string) =>
    path === "/puesta-en-marcha" ? Promise.resolve(datos) : path === "/inicio" ? new Promise(() => {}) : Promise.resolve([]),
  )
  useAuthStore.setState({ perfil: { id: "p1", equipo } as Perfil })
  render(
    <MemoryRouter>
      <BienvenidaPage />
    </MemoryRouter>,
  )
  await esperarConfiguracion()
}

describe("la tarjeta de avance en Inicio", () => {
  beforeEach(() => {
    apiFetch.mockReset()
    reiniciarPuestaEnMarcha()
  })

  it("dice cuánto va y lleva al siguiente paso", async () => {
    await montar(estadoPuesta({ uso: "listo", empresa: "listo", marca: "listo", modulos: "listo", servicios: "listo" }))
    expect(screen.getByText("Vas 5 de 10")).toBeTruthy()
    expect(screen.getByText("Sigue: Tus precios")).toBeTruthy()
    expect(screen.getByRole("link", { name: "Continuar" }).getAttribute("href")).toBe("/puesta-en-marcha?paso=precios")
    expect(lecturas()).toHaveLength(1)
  })

  it.each([
    ["inactivo", puestaInactiva()],
    ["completado", todoListo()],
  ])("%s: no hay tarjeta", async (_caso, datos) => {
    await montar(datos)
    expect(screen.queryByText(/^Vas /)).toBeNull()
  })

  it("ventas no la ve ni se pide el dato", async () => {
    await montar(estadoPuesta(), "ventas")
    expect(screen.queryByText(/^Vas /)).toBeNull()
    expect(lecturas()).toHaveLength(0)
  })

  it("al volver a Inicio se pone al día con lo hecho en otra pantalla", async () => {
    setPuestaEnMarcha(estadoPuesta({ uso: "listo" }))
    await montar(estadoPuesta({ uso: "listo", empresa: "listo" }))
    expect(screen.getByText("Vas 2 de 10")).toBeTruthy()
  })

  // Es el caso de una empresa que ya usaba la app: Inicio no debe pedirlo cada vez.
  it.each([
    ["no usa el asistente", puestaInactiva()],
    ["ya terminó", todoListo()],
  ])("si %s, volver a Inicio no lo vuelve a pedir", async (_caso, datos) => {
    setPuestaEnMarcha(datos)
    await montar(datos)
    expect(lecturas()).toHaveLength(0)
  })
})
