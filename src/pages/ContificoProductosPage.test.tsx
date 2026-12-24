import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { toast } from "sonner"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/lib/api-client"
import { listPilares } from "@/lib/api/pilar"
import { reiniciarPilares } from "@/lib/pilares-store"
import {
  cambiarPilarContificoProducto,
  crearContificoProductoPilar,
  eliminarContificoProductoPilar,
  listContificoProductoPilar,
} from "@/lib/config-api"
import { ContificoProductosPage } from "@/pages/ContificoProductosPage"
import type { ContificoProductoPilar } from "@/types/contifico-producto-pilar"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/api/pilar", async (original) => {
  const real = await original<typeof import("@/lib/api/pilar")>()
  return { ...real, listPilares: vi.fn(async () => real.PILARES_DE_HOY) }
})
vi.mock("@/lib/config-api", () => ({
  listContificoProductoPilar: vi.fn(),
  crearContificoProductoPilar: vi.fn(),
  cambiarPilarContificoProducto: vi.fn(),
  eliminarContificoProductoPilar: vi.fn(),
}))

// jsdom no trae lo que el Select de Radix usa al abrirse.
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => {}
  Element.prototype.scrollIntoView ??= () => {}
})

function producto(id: string, nombre_producto: string, pilar: ContificoProductoPilar["pilar"]): ContificoProductoPilar {
  return { id, organizacion_id: "org", nombre_producto, pilar }
}

function abrirSelect(trigger: HTMLElement) {
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: "mouse" })
}

describe("ContificoProductosPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("muestra el nombre exactamente como viene de Contífico, con su pilar", async () => {
    vi.mocked(listContificoProductoPilar).mockResolvedValue([producto("p1", "  CONTENIDO redes ", "marca")])
    render(<ContificoProductosPage />)
    const celda = await screen.findByText((_, el) => el?.tagName === "TD" && el.textContent === "  CONTENIDO redes ")
    expect(celda).toBeTruthy()
    expect(screen.getByRole("combobox", { name: /Pilar de\s+CONTENIDO redes/ }).textContent).toContain("Marca")
  })

  it("sin productos muestra el estado vacío", async () => {
    vi.mocked(listContificoProductoPilar).mockResolvedValue([])
    render(<ContificoProductosPage />)
    expect(await screen.findByText("Sin productos asignados")).toBeTruthy()
  })

  it("si falla la carga ofrece reintentar", async () => {
    vi.mocked(listContificoProductoPilar)
      .mockRejectedValueOnce(new ApiError(500, "Error interno del servidor"))
      .mockResolvedValueOnce([])
    render(<ContificoProductosPage />)
    expect(await screen.findByText("Error interno del servidor")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
    expect(await screen.findByText("Sin productos asignados")).toBeTruthy()
  })

  it("crea un producto con nombre y pilar", async () => {
    vi.mocked(listContificoProductoPilar)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([producto("p9", "Videos", "crecimiento")])
    vi.mocked(crearContificoProductoPilar).mockResolvedValue(producto("p9", "Videos", "crecimiento"))
    render(<ContificoProductosPage />)
    fireEvent.click((await screen.findAllByRole("button", { name: "Agregar producto" }))[0])

    const dialogo = await screen.findByRole("dialog")
    fireEvent.change(within(dialogo).getByLabelText("Producto en Contífico"), { target: { value: " Videos " } })
    abrirSelect(within(dialogo).getByRole("combobox"))
    fireEvent.click(await screen.findByRole("option", { name: "Crecimiento" }))
    fireEvent.click(within(dialogo).getByRole("button", { name: "Agregar" }))

    await waitFor(() =>
      expect(crearContificoProductoPilar).toHaveBeenCalledWith({ nombre_producto: "Videos", pilar: "crecimiento" }),
    )
    expect(await screen.findByText("Videos")).toBeTruthy()
  })

  it("cambia el pilar de una fila; si el servidor lo niega (403) avisa y deja el pilar guardado", async () => {
    vi.mocked(listContificoProductoPilar).mockResolvedValue([producto("p1", "Contenido", "marca")])
    vi.mocked(cambiarPilarContificoProducto).mockRejectedValueOnce(
      new ApiError(403, "Solo el equipo administrativo puede hacer esto"),
    )
    render(<ContificoProductosPage />)
    const trigger = await screen.findByRole("combobox", { name: "Pilar de Contenido" })
    abrirSelect(trigger)
    fireEvent.click(await screen.findByRole("option", { name: "Transversal" }))

    await waitFor(() => expect(cambiarPilarContificoProducto).toHaveBeenCalledWith("p1", "transversal"))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Solo el equipo administrativo puede hacer esto"),
    )
    expect(screen.getByRole("combobox", { name: "Pilar de Contenido" }).textContent).toContain("Marca")
  })

  it("quitar pide confirmación y recién entonces borra", async () => {
    vi.mocked(listContificoProductoPilar)
      .mockResolvedValueOnce([producto("p1", "Contenido", "marca")])
      .mockResolvedValueOnce([])
    vi.mocked(eliminarContificoProductoPilar).mockResolvedValue(undefined)
    render(<ContificoProductosPage />)
    fireEvent.click(await screen.findByRole("button", { name: "Quitar Contenido" }))
    expect(eliminarContificoProductoPilar).not.toHaveBeenCalled()

    const dialogo = await screen.findByRole("dialog")
    expect(dialogo.textContent).toContain("«Contenido»")
    fireEvent.click(within(dialogo).getByRole("button", { name: "Quitar" }))
    await waitFor(() => expect(eliminarContificoProductoPilar).toHaveBeenCalledWith("p1"))
    expect(await screen.findByText("Sin productos asignados")).toBeTruthy()
  })

  async function abrirAlta() {
    vi.mocked(listContificoProductoPilar).mockResolvedValue([])
    render(<ContificoProductosPage />)
    fireEvent.click((await screen.findAllByRole("button", { name: "Agregar producto" }))[0])
    return screen.findByRole("dialog")
  }

  it("si no se pudieron leer los pilares, el diálogo lo dice y ofrece reintentar", async () => {
    reiniciarPilares()
    vi.mocked(listPilares).mockRejectedValue(new ApiError(500, "Error"))
    const dialogo = await abrirAlta()
    expect(await within(dialogo).findByText("No se pudieron cargar los pilares.")).toBeTruthy()
    expect(within(dialogo).getByRole("button", { name: "Reintentar" })).toBeTruthy()
  })

  it("sin pilares activos, el diálogo lo explica", async () => {
    reiniciarPilares()
    vi.mocked(listPilares).mockResolvedValue([])
    const dialogo = await abrirAlta()
    expect(await within(dialogo).findByText(/No hay pilares activos/)).toBeTruthy()
  })
})
