import { act, fireEvent, render, screen } from "@testing-library/react"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/lib/api-client"
import { deleteCausaPerdida, getConfiguracionGeneral, listCausasPerdida, upsertCausaPerdida } from "@/lib/config-api"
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

  // El servidor manda la clave con su valor por defecto aunque falte la 0114, y rechaza recibirla.
  it("renombrar sin tocar la casilla no manda `exige_intentos`", async () => {
    vi.mocked(listCausasPerdida).mockResolvedValue([fila({ exige_intentos: true })])
    render(<CausasPerdidaPage />)
    await screen.findByText("Se piden")
    await pulsar("Editar")
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Otro nombre" } })
    await pulsar("Guardar")
    expect(vi.mocked(upsertCausaPerdida).mock.calls[0][0]).toMatchObject({ id: "k1", nombre: "Otro nombre" })
    expect(vi.mocked(upsertCausaPerdida).mock.calls[0][0].exige_intentos).toBeUndefined()
  })

  it.each([
    [false, undefined],
    [true, false],
  ])("al crear, con la casilla desmarcada = %s, manda exige_intentos = %s", async (desmarcar, enviado) => {
    vi.mocked(listCausasPerdida).mockResolvedValue([fila({ exige_intentos: true })])
    render(<CausasPerdidaPage />)
    await screen.findByText("Se piden")
    await pulsar("Nueva causa")
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Precio" } })
    if (desmarcar) {
      fireEvent.click(casilla()!)
    }
    await pulsar("Guardar")
    expect(vi.mocked(upsertCausaPerdida).mock.calls[0][0].exige_intentos).toBe(enviado)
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

  it.each([
    [new ApiError(409, "Esta causa ya se usó en una venta."), "Esta causa ya se usó en una venta."],
    [new TypeError("Failed to fetch"), "No se pudo eliminar la causa. Revisa tu conexión e intenta de nuevo."],
  ])("si no se puede eliminar, dice por qué y la causa sigue en la lista", async (error, mensaje) => {
    vi.mocked(listCausasPerdida).mockResolvedValue([fila()])
    vi.mocked(deleteCausaPerdida).mockRejectedValue(error)
    render(<CausasPerdidaPage />)
    await screen.findByText("No es el perfil")
    await pulsar("Eliminar")
    expect(toast.error).toHaveBeenCalledWith(mensaje)
    expect(toast.success).not.toHaveBeenCalled()
    expect(screen.getByText("No es el perfil")).toBeTruthy()
  })

  it("al eliminar lo confirma y vuelve a leer la lista", async () => {
    vi.mocked(listCausasPerdida).mockResolvedValueOnce([fila()]).mockResolvedValue([])
    vi.mocked(deleteCausaPerdida).mockResolvedValue(undefined as never)
    render(<CausasPerdidaPage />)
    await screen.findByText("No es el perfil")
    await pulsar("Eliminar")
    expect(toast.success).toHaveBeenCalledWith("Causa eliminada.")
    expect(await screen.findByText("Sin causas")).toBeTruthy()
  })
})
