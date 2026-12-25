import { act, fireEvent, render, screen } from "@testing-library/react"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/lib/api-client"
import { listCausasPerdida, upsertCausaPerdida } from "@/lib/config-api"
import { CausasPerdidaPage } from "@/pages/CausasPerdidaPage"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/config-api", () => ({
  MOCK_ORGANIZACION_ID: "org",
  listCausasPerdida: vi.fn(),
  upsertCausaPerdida: vi.fn(),
  deleteCausaPerdida: vi.fn(),
}))

const fila = (extra: object = {}) => ({ id: "k1", organizacion_id: "org", nombre: "No es el perfil", ...extra })
const pulsar = async (name: string) => {
  await act(async () => fireEvent.click(screen.getByRole("button", { name })))
}
const casilla = () => screen.queryByRole("checkbox", { name: "Pedir los intentos mínimos" })

describe("Causas de pérdida: intentos mínimos", () => {
  beforeEach(() => {
    vi.resetAllMocks()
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
})
