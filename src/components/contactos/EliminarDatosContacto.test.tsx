import { fireEvent, render, screen } from "@testing-library/react"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EliminarDatosContacto } from "@/components/contactos/EliminarDatosContacto"
import { ApiError } from "@/lib/api-client"
import { eliminarDatosContacto } from "@/lib/api/contacto"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/api/contacto", () => ({ eliminarDatosContacto: vi.fn() }))

const alEliminar = vi.fn()

function abrir() {
  render(<EliminarDatosContacto contactoId="c1" nombre="Ana Ruiz" onEliminado={alEliminar} />)
  fireEvent.click(screen.getByRole("button", { name: "Eliminar datos personales" }))
}

const confirmar = () => screen.getByRole("button", { name: "Eliminar definitivamente" }) as HTMLButtonElement
const escribir = (value: string) =>
  fireEvent.change(screen.getByLabelText(/Escribí ELIMINAR/), { target: { value } })

describe("EliminarDatosContacto", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("no deja confirmar hasta escribir ELIMINAR", () => {
    abrir()
    expect(confirmar().disabled).toBe(true)
    escribir("eliminar")
    expect(confirmar().disabled).toBe(true)
    escribir("ELIMINAR")
    expect(confirmar().disabled).toBe(false)
  })

  it("al eliminar muestra lo que queda fuera de prometIO y avisa a la ficha", async () => {
    vi.mocked(eliminarDatosContacto).mockResolvedValue({
      contacto_id: "c1",
      pendiente_fuera_de_prometio: ["Contífico (facturas)"],
    })
    abrir()
    escribir("ELIMINAR")
    fireEvent.click(confirmar())
    expect(await screen.findByText("Contífico (facturas)")).toBeTruthy()
    expect(eliminarDatosContacto).toHaveBeenCalledWith("c1")
    expect(alEliminar).toHaveBeenCalledTimes(1)
  })

  it("si el servidor falla muestra el motivo y no da nada por borrado", async () => {
    vi.mocked(eliminarDatosContacto).mockRejectedValue(new ApiError(500, "Error interno del servidor"))
    abrir()
    escribir("ELIMINAR")
    fireEvent.click(confirmar())
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith("Error interno del servidor"))
    expect(alEliminar).not.toHaveBeenCalled()
    expect(confirmar().disabled).toBe(false)
  })
})
