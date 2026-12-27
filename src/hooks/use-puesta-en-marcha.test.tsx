import { act, render, screen } from "@testing-library/react"
import { useEffect } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { marcarPaso, usePuestaEnMarcha } from "@/hooks/use-puesta-en-marcha"
import { ApiError } from "@/lib/api-client"
import { leerSnapshotPuestaEnMarcha, reiniciarPuestaEnMarcha } from "@/lib/puesta-en-marcha-store"
import { limpiarSesion, useAuthStore } from "@/store/auth-store"
import { estadoPuesta } from "@/test/puesta-en-marcha"
import type { EstadoPuestaEnMarcha } from "@/types/puesta-en-marcha"
import type { Perfil } from "@/types/perfil"

const apiFetch = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiFetch,
}))

let recargar: () => Promise<void> = async () => {}

function Sonda() {
  const estado = usePuestaEnMarcha()
  useEffect(() => {
    recargar = estado.recargar
  })
  const { datos, fallo } = estado
  return <p>{fallo ? "fallo " : ""}{datos ? (datos.activo ? `vas ${datos.listos}` : "inactivo") : "sin datos"}</p>
}

const conEquipo = (equipo: Perfil["equipo"]) => useAuthStore.setState({ perfil: { id: "p1", equipo } as Perfil })

function diferido() {
  let resolver: (d: EstadoPuestaEnMarcha) => void = () => {}
  const promesa = new Promise<EstadoPuestaEnMarcha>((r) => (resolver = r))
  return { promesa, resolver }
}

describe("usePuestaEnMarcha", () => {
  beforeEach(() => {
    apiFetch.mockReset()
    reiniciarPuestaEnMarcha()
    conEquipo("administrativo")
  })

  it("comparte una sola lectura", async () => {
    apiFetch.mockResolvedValue(estadoPuesta({ uso: "listo" }))
    render(<><Sonda /><Sonda /></>)
    expect(await screen.findAllByText("vas 1")).toHaveLength(2)
    expect(apiFetch).toHaveBeenCalledTimes(1)
  })

  it.each(["ventas", "marketing", "proveedores"] as const)("%s no pide nada", async (equipo) => {
    conEquipo(equipo)
    render(<Sonda />)
    await act(() => recargar())
    expect(screen.getByText("sin datos")).toBeTruthy()
    expect(apiFetch).not.toHaveBeenCalled()
  })

  it("un servidor que todavía no tiene la ruta (404) cuenta como inactivo", async () => {
    apiFetch.mockRejectedValue(new ApiError(404, "Not Found"))
    render(<Sonda />)
    expect(await screen.findByText("inactivo")).toBeTruthy()
  })

  it("si falla lo dice, y recargar se recupera", async () => {
    apiFetch.mockRejectedValueOnce(new ApiError(503, "No se pudo leer."))
    render(<Sonda />)
    await screen.findByText("fallo sin datos")
    apiFetch.mockResolvedValue(estadoPuesta({ uso: "listo" }))
    await act(() => recargar())
    expect(screen.getByText("vas 1")).toBeTruthy()
    expect(apiFetch).toHaveBeenCalledTimes(2)
  })

  it("si falla una recarga conserva lo que ya se sabía", async () => {
    apiFetch.mockResolvedValueOnce(estadoPuesta({ uso: "listo" }))
    render(<Sonda />)
    await screen.findByText("vas 1")
    apiFetch.mockRejectedValue(new Error("caído"))
    await act(() => recargar())
    expect(screen.getByText("fallo vas 1")).toBeTruthy()
  })

  it("una lectura vieja no pisa lo que se acaba de confirmar", async () => {
    const lectura = diferido()
    apiFetch.mockReturnValueOnce(lectura.promesa)
    render(<Sonda />)
    apiFetch.mockResolvedValueOnce(estadoPuesta({ uso: "listo", empresa: "listo" }))
    await act(async () => void (await marcarPaso("empresa", { estado: "confirmado" })))
    await act(async () => lectura.resolver(estadoPuesta({ uso: "listo" })))
    expect(screen.getByText("vas 2")).toBeTruthy()
  })

  it("dos confirmaciones que responden en desorden: la vieja no pisa a la nueva y se vuelve a leer", async () => {
    apiFetch.mockResolvedValueOnce(estadoPuesta())
    render(<Sonda />)
    await screen.findByText("vas 0")
    const primera = diferido()
    const segunda = diferido()
    const lectura = diferido()
    apiFetch.mockReturnValueOnce(primera.promesa).mockReturnValueOnce(segunda.promesa).mockReturnValueOnce(lectura.promesa)
    void marcarPaso("empresa", { estado: "confirmado" })
    void marcarPaso("marca", { estado: "confirmado" })
    await act(async () => segunda.resolver(estadoPuesta({ empresa: "listo", marca: "listo" })))
    expect(screen.getByText("vas 2")).toBeTruthy()
    await act(async () => primera.resolver(estadoPuesta({ empresa: "listo" })))
    expect(screen.getByText("vas 2")).toBeTruthy()
    // Cuál de las dos vio primero el servidor no se sabe desde aquí: decide una lectura nueva.
    await act(async () => lectura.resolver(estadoPuesta({ empresa: "listo", marca: "listo", meta: "listo" })))
    expect(screen.getByText("vas 3")).toBeTruthy()
  })

  it("cerrar sesión borra el estado, también si había una confirmación en camino", async () => {
    apiFetch.mockResolvedValueOnce(estadoPuesta({ uso: "listo" }))
    const { unmount } = render(<Sonda />)
    await screen.findByText("vas 1")
    const envio = diferido()
    apiFetch.mockReturnValueOnce(envio.promesa)
    const marcado = marcarPaso("empresa", { estado: "confirmado" })
    unmount()
    limpiarSesion()
    expect(leerSnapshotPuestaEnMarcha().datos).toBeNull()
    envio.resolver(estadoPuesta({ uso: "listo", empresa: "listo" }))
    await marcado
    expect(leerSnapshotPuestaEnMarcha().datos).toBeNull()
    expect(apiFetch).toHaveBeenCalledTimes(2)
  })
})
