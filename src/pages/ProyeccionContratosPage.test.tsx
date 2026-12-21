import { render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ProyeccionContratosPage } from "@/pages/ProyeccionContratosPage"
import { apagarModulos, sinConfigurarModulos } from "@/test/modulos"

const getProyeccion = vi.hoisted(() => vi.fn())

vi.mock("@/lib/api/contrato-recurrente", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/contrato-recurrente")>()),
  getProyeccion,
}))

vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router-dom")>()),
  useOutletContext: () => ({ version: 0 }),
}))

function montar() {
  render(
    <MemoryRouter>
      <ProyeccionContratosPage />
    </MemoryRouter>,
  )
}

describe("ProyeccionContratosPage", () => {
  beforeEach(() => {
    getProyeccion.mockReset()
    getProyeccion.mockResolvedValue([])
    sinConfigurarModulos()
  })

  it("con Contífico encendido ofrece comparar con lo facturado", async () => {
    montar()
    expect(await screen.findByText(/Comparar con lo facturado en Contífico/)).toBeTruthy()
  })

  it("con Contífico apagado no ofrece comparar ni lo pide al servidor", async () => {
    apagarModulos("contifico")
    montar()
    await waitFor(() => expect(getProyeccion).toHaveBeenCalled())
    expect(screen.queryByText(/Comparar con lo facturado/)).toBeNull()
    expect(getProyeccion.mock.calls.every(([q]) => q.incluir_contifico !== true)).toBe(true)
  })
})
