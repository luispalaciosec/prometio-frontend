import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PilaresEditor } from "@/components/pilares/PilaresEditor"
import { ApiError } from "@/lib/api-client"
import { PILARES_DE_HOY, createPilar, deletePilar, listPilares, updatePilar, type Pilar } from "@/lib/api/pilar"
import { reiniciarPilares } from "@/lib/pilares-store"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/api/pilar", async (original) => ({
  ...(await original<typeof import("@/lib/api/pilar")>()),
  listPilares: vi.fn(),
  createPilar: vi.fn(),
  updatePilar: vi.fn(),
  deletePilar: vi.fn(),
}))

let servidor: Pilar[]

function pilar(clave: string, nombre: string, orden: number, activo = true): Pilar {
  return { id: `id-${clave}`, clave, nombre, orden, activo }
}

const nombres = () => screen.getAllByRole("listitem").map((li) => li.querySelector("[data-nombre]")?.textContent)

async function montar() {
  render(<PilaresEditor editable />)
  await screen.findByText("Marca")
}

describe("PilaresEditor", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    reiniciarPilares()
    servidor = [pilar("marca", "Marca", 1), pilar("web", "Web", 2), pilar("viejo", "Viejo", 3, false)]
    vi.mocked(listPilares).mockImplementation(async () => [...servidor].sort((a, b) => a.orden - b.orden))
    vi.mocked(createPilar).mockImplementation(async (nombre) => {
      const nuevo = pilar("nuevo", nombre, servidor.length + 1)
      servidor.push(nuevo)
      return nuevo
    })
    vi.mocked(updatePilar).mockImplementation(async (id, cambios) => {
      servidor = servidor.map((p) => (p.id === id ? { ...p, ...cambios } : p))
      return servidor.find((p) => p.id === id)!
    })
  })

  it("crea un pilar", async () => {
    await montar()
    fireEvent.change(screen.getByLabelText("Nuevo pilar"), { target: { value: " Datos " } })
    fireEvent.click(screen.getByRole("button", { name: "Agregar pilar" }))
    await screen.findByText("Datos")
    expect(createPilar).toHaveBeenCalledWith("Datos")
  })

  it("renombra en la misma fila y devuelve el foco al botón", async () => {
    await montar()
    fireEvent.click(screen.getByRole("button", { name: "Renombrar Web" }))
    const campo = screen.getByLabelText("Nuevo nombre de Web")
    expect(document.activeElement).toBe(campo)
    fireEvent.change(campo, { target: { value: "Sitios" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
    const boton = await screen.findByRole("button", { name: "Renombrar Sitios" })
    expect(updatePilar).toHaveBeenCalledWith("id-web", { nombre: "Sitios" })
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })

  it("ordena con Subir y Bajar y el foco sigue en el botón usado", async () => {
    await montar()
    expect(screen.getByRole("button", { name: "Subir Marca" }).getAttribute("aria-disabled")).toBe("true")
    const bajar = screen.getByRole("button", { name: "Bajar Marca" })
    bajar.focus()
    fireEvent.click(bajar)
    await waitFor(() => expect(nombres()).toEqual(["Web", "Marca", "Viejo"]))
    expect(updatePilar).toHaveBeenCalledWith("id-web", { orden: 1 })
    expect(updatePilar).toHaveBeenCalledWith("id-marca", { orden: 2 })
    expect(updatePilar).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Bajar Marca" })))
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Subir Marca" })))
    await waitFor(() => expect(nombres()).toEqual(["Marca", "Web", "Viejo"]))
  })

  it("desactiva y vuelve a activar", async () => {
    await montar()
    fireEvent.click(screen.getByRole("button", { name: "Desactivar Web" }))
    await screen.findByRole("button", { name: "Activar Web" })
    expect(updatePilar).toHaveBeenCalledWith("id-web", { activo: false })
    fireEvent.click(screen.getByRole("button", { name: "Activar Viejo" }))
    await screen.findByRole("button", { name: "Desactivar Viejo" })
  })

  it("al borrar uno en uso muestra el 409 del servidor y lo deja", async () => {
    vi.mocked(deletePilar).mockRejectedValue(
      new ApiError(409, "Este pilar está en uso. Desactívalo para que no se ofrezca más."),
    )
    await montar()
    fireEvent.click(screen.getByRole("button", { name: "Eliminar Web" }))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Este pilar está en uso. Desactívalo para que no se ofrezca más."),
    )
    expect(screen.getByText("Web")).toBeTruthy()
  })

  it("sin la migración (id nulo) solo se leen", async () => {
    vi.mocked(listPilares).mockResolvedValue(PILARES_DE_HOY)
    await montar()
    expect(screen.getByText("Transversal")).toBeTruthy()
    expect(screen.queryByRole("button")).toBeNull()
    expect(screen.queryByLabelText("Nuevo pilar")).toBeNull()
    expect(screen.getByText(/falta actualizar la base de datos/)).toBeTruthy()
  })

  it("si la lectura falla ofrece reintentar y no dice que no hay pilares", async () => {
    vi.mocked(listPilares).mockRejectedValueOnce(new ApiError(500, "Error interno"))
    render(<PilaresEditor editable />)
    expect(await screen.findByText("No se pudieron cargar los pilares.")).toBeTruthy()
    expect(screen.queryByText(/Todavía no hay pilares/)).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
    await screen.findByText("Marca")
  })
})
