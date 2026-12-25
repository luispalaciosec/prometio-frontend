import { act, fireEvent, render, screen } from "@testing-library/react"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/lib/api-client"
import { getConfiguracionGeneral, listCausasPerdida, upsertCausaPerdida } from "@/lib/config-api"
import { CausasPerdidaPage } from "@/pages/CausasPerdidaPage"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/config-api", () => ({
  MOCK_ORGANIZACION_ID: "org",
  getConfiguracionGeneral: vi.fn(),
  listCausasPerdida: vi.fn(),
  upsertCausaPerdida: vi.fn(),
  deleteCausaPerdida: vi.fn(),
}))

const general = (intentos_nivel?: string) => ({ intentos_nivel }) as ConfiguracionGeneral
const fila = (extra: object = {}) => ({ id: "k1", organizacion_id: "org", nombre: "No es el perfil", ...extra })
const pulsar = async (name: string) => {
  await act(async () => fireEvent.click(screen.getByRole("button", { name })))
}
const casilla = () => screen.queryByRole("checkbox", { name: "Pedir los intentos mínimos" })

describe("Causas de pérdida: intentos mínimos", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(general("avisa"))
  })

  it("se ve en la lista y se cambia por motivo", async () => {
    vi.mocked(listCausasPerdida).mockResolvedValue([fila({ exige_intentos: true })])
    render(<CausasPerdidaPage />)
    expect(await screen.findByText("Se piden")).toBeTruthy()
    await pulsar("Editar")
    expect(casilla()?.getAttribute("aria-checked")).toBe("true")
    fireEvent.click(casilla()!)
    await pulsar("Guardar")
    expect(upsertCausaPerdida).toHaveBeenCalledWith(expect.objectContaining({ id: "k1", exige_intentos: false }))
  })

  it("sin la 0114 no se ofrece ni se envía", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(general())
    vi.mocked(listCausasPerdida).mockResolvedValue([fila()])
    render(<CausasPerdidaPage />)
    await screen.findByText("No es el perfil")
    expect(screen.queryByText("Intentos mínimos")).toBeNull()
    await pulsar("Editar")
    expect(casilla()).toBeNull()
    await pulsar("Guardar")
    expect(vi.mocked(upsertCausaPerdida).mock.calls[0][0].exige_intentos).toBeUndefined()
  })

  it("si no se pudo guardar muestra el texto del servidor y el diálogo sigue abierto", async () => {
    vi.mocked(listCausasPerdida).mockResolvedValue([fila({ exige_intentos: true })])
    vi.mocked(upsertCausaPerdida).mockRejectedValue(new ApiError(409, "Falta aplicar la migración 0114."))
    render(<CausasPerdidaPage />)
    await screen.findByText("Se piden")
    await pulsar("Editar")
    await pulsar("Guardar")
    expect(toast.error).toHaveBeenCalledWith("Falta aplicar la migración 0114.")
    expect(screen.getByRole("dialog")).toBeTruthy()
  })

  it("con los intentos apagados no dice que se piden, y explica dónde se activan", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(general("no"))
    vi.mocked(listCausasPerdida).mockResolvedValue([fila({ exige_intentos: true })])
    render(<CausasPerdidaPage />)
    expect(await screen.findByText("Apagado")).toBeTruthy()
    expect(screen.queryByText("Se piden")).toBeNull()
    await pulsar("Editar")
    const ayuda = document.getElementById(casilla()!.getAttribute("aria-describedby")!)!.textContent
    expect(ayuda).toMatch(/Solo cuenta si activas los intentos en Tu proceso de venta › Al perder una venta/)
  })

  it("con la lista vacía ofrece la casilla en la primera causa", async () => {
    vi.mocked(listCausasPerdida).mockResolvedValue([])
    render(<CausasPerdidaPage />)
    await screen.findByText("Sin causas")
    await act(async () => fireEvent.click(screen.getAllByRole("button", { name: "Nueva causa" })[0]))
    expect(casilla()?.getAttribute("aria-checked")).toBe("true")
  })

  it("si no se pudo leer la configuración, las causas se ven igual", async () => {
    vi.mocked(getConfiguracionGeneral).mockRejectedValue(new ApiError(503, "No disponible"))
    vi.mocked(listCausasPerdida).mockResolvedValue([fila({ exige_intentos: true })])
    render(<CausasPerdidaPage />)
    expect(await screen.findByText("No es el perfil")).toBeTruthy()
    expect(screen.getByText("Se piden")).toBeTruthy()
  })
})
