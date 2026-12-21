import { act, render, screen } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ModuloRoute } from "@/components/modulo-route"
import { getConfiguracionGeneral } from "@/lib/config-api"
import { reiniciarModulos, setModulos } from "@/lib/modulos-store"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

vi.mock("@/lib/config-api", () => ({ getConfiguracionGeneral: vi.fn() }))

function montar() {
  return render(
    <MemoryRouter initialEntries={["/seo"]}>
      <Routes>
        <Route
          path="/seo"
          element={
            <ModuloRoute modulo="seo">
              <p>pagina seo</p>
            </ModuloRoute>
          }
        />
        <Route path="/" element={<p>inicio</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe("ModuloRoute", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    reiniciarModulos()
  })

  it("con el módulo encendido muestra la página", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({ modulo_seo: true } as ConfiguracionGeneral)
    montar()
    expect(await screen.findByText("pagina seo")).toBeTruthy()
  })

  it("mientras no se sabe la respuesta muestra la página, sin redirigir", () => {
    vi.mocked(getConfiguracionGeneral).mockReturnValue(new Promise(() => {}))
    montar()
    expect(screen.getByText("pagina seo")).toBeTruthy()
    expect(screen.queryByText("inicio")).toBeNull()
  })

  it("si la lectura falla muestra la página", async () => {
    vi.mocked(getConfiguracionGeneral).mockRejectedValue(new Error("caído"))
    montar()
    await act(async () => {})
    expect(screen.getByText("pagina seo")).toBeTruthy()
  })

  it("con el módulo apagado y ya conocido redirige a /", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({ modulo_seo: false } as ConfiguracionGeneral)
    montar()
    expect(await screen.findByText("inicio")).toBeTruthy()
    expect(screen.queryByText("pagina seo")).toBeNull()
  })

  it("si se apaga con la pantalla abierta, sale a /", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({} as ConfiguracionGeneral)
    montar()
    await screen.findByText("pagina seo")
    act(() => setModulos({ seo: false }))
    expect(await screen.findByText("inicio")).toBeTruthy()
  })
})
