import { act, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useVendeAPersonas } from "@/hooks/use-vende-a-personas"
import { getConfiguracionGeneral } from "@/lib/config-api"
import { reiniciarVendeAPersonas, setVendeAPersonas } from "@/lib/vende-a-personas-store"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

vi.mock("@/lib/config-api", () => ({ getConfiguracionGeneral: vi.fn() }))

function Sonda() {
  return <p>{useVendeAPersonas() ? "a personas" : "solo empresas"}</p>
}

const responde = (config: Partial<ConfiguracionGeneral> | null) =>
  vi.mocked(getConfiguracionGeneral).mockResolvedValue(config as ConfiguracionGeneral | null)

describe("useVendeAPersonas", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    reiniciarVendeAPersonas()
  })

  it("mientras carga dice que no; con el interruptor encendido, que sí", async () => {
    responde({ vende_a_personas: true })
    render(<Sonda />)
    expect(screen.getByText("solo empresas")).toBeTruthy()
    expect(await screen.findByText("a personas")).toBeTruthy()
  })

  it.each([
    ["el servidor no lo trae", {}],
    ["todavía no hay configuración", null],
  ])("si %s, no", async (_, config) => {
    responde(config)
    render(<Sonda />)
    await waitFor(() => expect(getConfiguracionGeneral).toHaveBeenCalled())
    await act(async () => {})
    expect(screen.getByText("solo empresas")).toBeTruthy()
  })

  it("si la lectura falla, no; y la siguiente pantalla lo vuelve a intentar", async () => {
    vi.mocked(getConfiguracionGeneral).mockRejectedValueOnce(new Error("sin red"))
    const primera = render(<Sonda />)
    await act(async () => {})
    expect(screen.getByText("solo empresas")).toBeTruthy()
    primera.unmount()
    responde({ vende_a_personas: true })
    render(<Sonda />)
    expect(await screen.findByText("a personas")).toBeTruthy()
  })

  it("dos pantallas comparten la lectura, y guardar el cambio las actualiza", async () => {
    responde({ vende_a_personas: false })
    render(<Sonda />)
    render(<Sonda />)
    await act(async () => {})
    expect(getConfiguracionGeneral).toHaveBeenCalledTimes(1)
    act(() => setVendeAPersonas(true))
    expect(screen.getAllByText("a personas")).toHaveLength(2)
  })

  it("al cerrar la sesión se olvida y se vuelve a pedir", async () => {
    responde({ vende_a_personas: true })
    render(<Sonda />)
    await screen.findByText("a personas")
    responde({ vende_a_personas: false })
    await act(async () => reiniciarVendeAPersonas())
    expect(screen.getByText("solo empresas")).toBeTruthy()
    expect(getConfiguracionGeneral).toHaveBeenCalledTimes(2)
  })
})
