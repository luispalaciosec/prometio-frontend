import { act, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { usePilares } from "@/hooks/use-pilares"
import { ApiError, apiFetch } from "@/lib/api-client"
import { opcionesPilar, reiniciarPilares } from "@/lib/pilares-store"

vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiFetch: vi.fn(),
}))

function Sonda() {
  const { nombre, activos } = usePilares()
  return (
    <>
      <p>marca: {nombre("marca")}</p>
      <p>propio: {nombre("datos")}</p>
      <p>activos: {activos.map((p) => p.nombre).join(",")}</p>
    </>
  )
}

describe("usePilares", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    reiniciarPilares()
  })

  it("mientras carga no muestra ninguna clave cruda", () => {
    vi.mocked(apiFetch).mockReturnValue(new Promise(() => {}))
    render(<Sonda />)
    expect(screen.getByText("marca: Marca")).toBeTruthy()
    expect(screen.getByText("propio: …")).toBeTruthy()
  })

  it("usa los pilares de la empresa y una sola lectura para todos", async () => {
    vi.mocked(apiFetch).mockResolvedValue([
      { id: "1", clave: "marca", nombre: "Imagen", orden: 1, activo: false },
      { id: "2", clave: "datos", nombre: "Datos", orden: 2, activo: true },
    ])
    render(<Sonda />)
    render(<Sonda />)
    await waitFor(() => expect(screen.getAllByText("marca: Imagen")).toHaveLength(2))
    expect(screen.getAllByText("activos: Datos")).toHaveLength(2)
    expect(apiFetch).toHaveBeenCalledTimes(1)
  })

  it("con 404 (backend anterior) usa los cuatro de hoy", async () => {
    vi.mocked(apiFetch).mockRejectedValue(new ApiError(404, "Not Found"))
    render(<Sonda />)
    await screen.findByText("activos: Marca,Crecimiento,Transformación,Transversal")
  })

  it("con otro error no inventa pilares", async () => {
    vi.mocked(apiFetch).mockRejectedValue(new ApiError(500, "Error"))
    render(<Sonda />)
    await waitFor(() => expect(apiFetch).toHaveBeenCalled())
    expect(screen.getByText("activos:")).toBeTruthy()
  })

  it("una clave desconocida vuelve a leer una sola vez y toma el pilar nuevo", async () => {
    const marca = { id: "1", clave: "marca", nombre: "Marca", orden: 1, activo: true }
    vi.mocked(apiFetch)
      .mockResolvedValueOnce([marca])
      .mockResolvedValue([marca, { id: "2", clave: "datos", nombre: "Datos", orden: 2, activo: true }])
    render(<Sonda />)
    await screen.findByText("propio: Datos")
    expect(apiFetch).toHaveBeenCalledTimes(2)
  })

  it("si la clave sigue sin existir no entra en un bucle", async () => {
    vi.mocked(apiFetch).mockImplementation(async () => [
      { id: "1", clave: "marca", nombre: "Marca", orden: 1, activo: true },
    ])
    const { rerender } = render(<Sonda />)
    await screen.findByText("propio: datos")
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
    rerender(<Sonda />)
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
    expect(apiFetch).toHaveBeenCalledTimes(2)
  })

  it("varias claves desconocidas a la vez comparten una sola relectura", async () => {
    vi.mocked(apiFetch).mockImplementation(async () => [
      { id: "1", clave: "marca", nombre: "Marca", orden: 1, activo: true },
    ])
    function Varias() {
      const { nombre } = usePilares()
      return <p>{["uno", "dos", "tres"].map(nombre).join(",")}</p>
    }
    render(<Varias />)
    await screen.findByText("uno,dos,tres")
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
    expect(apiFetch).toHaveBeenCalledTimes(2)
  })

  it("un desactivado solo se ofrece si es el valor actual", () => {
    const activos = [
      { id: "2", clave: "datos", nombre: "Datos", orden: 2, activo: true },
      { id: "3", clave: "viejo", nombre: "Viejo", orden: 3, activo: false },
    ]
    const nombre = (clave: string) => (clave === "viejo" ? "Viejo" : clave)
    expect(opcionesPilar(activos, null, nombre)).toEqual([{ clave: "datos", nombre: "Datos" }])
    expect(opcionesPilar(activos, "datos", nombre)).toEqual([{ clave: "datos", nombre: "Datos" }])
    expect(opcionesPilar(activos, "viejo", nombre)).toEqual([
      { clave: "datos", nombre: "Datos" },
      { clave: "viejo", nombre: "Viejo (desactivado)" },
    ])
  })

  it("una clave que no está en la lista no se rotula «(desactivado)»", () => {
    const pilares = [{ id: "2", clave: "datos", nombre: "Datos", orden: 2, activo: true }]
    expect(opcionesPilar(pilares, "ajeno", (clave) => clave)).toEqual([
      { clave: "datos", nombre: "Datos" },
      { clave: "ajeno", nombre: "ajeno" },
    ])
  })
})
