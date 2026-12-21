import { act, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useModulo, useModulos, useModulosCarga } from "@/hooks/use-modulos"
import { useUsaPilares } from "@/hooks/use-usa-pilares"
import { getConfiguracionGeneral } from "@/lib/config-api"
import { reiniciarModulos, setModulos } from "@/lib/modulos-store"
import { reiniciarUsaPilares } from "@/lib/usa-pilares-store"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

vi.mock("@/lib/config-api", () => ({ getConfiguracionGeneral: vi.fn() }))

function Sonda() {
  const tv = useModulo("tv")
  const { conocido, fallo } = useModulosCarga()
  return (
    <p>
      {tv ? "tv encendido" : "tv apagado"} / {conocido ? "conocido" : "desconocido"}
      {fallo ? " / fallo" : ""}
    </p>
  )
}

function SondaTodos() {
  const todos = useModulos()
  return <p>{todos.seo && todos.salud ? "todo encendido" : "algo apagado"}</p>
}

describe("useModulo", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    reiniciarModulos()
    reiniciarUsaPilares()
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({} as ConfiguracionGeneral)
  })

  it("responde encendido y desconocido mientras carga", () => {
    vi.mocked(getConfiguracionGeneral).mockReturnValue(new Promise(() => {}))
    render(<Sonda />)
    expect(screen.getByText("tv encendido / desconocido")).toBeTruthy()
  })

  it("toma lo que dice la configuración cuando llega", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({ modulo_tv: false } as ConfiguracionGeneral)
    render(<Sonda />)
    await screen.findByText("tv apagado / conocido")
  })

  it("con el campo ausente deja todo encendido pero ya conocido", async () => {
    render(<Sonda />)
    await screen.findByText("tv encendido / conocido")
  })

  it("si la lectura falla todo sigue encendido y se marca el fallo", async () => {
    vi.mocked(getConfiguracionGeneral).mockRejectedValue(new Error("caído"))
    render(<Sonda />)
    await screen.findByText("tv encendido / desconocido / fallo")
  })

  it("setModulos actualiza todos los componentes montados", async () => {
    render(<Sonda />)
    render(<SondaTodos />)
    await screen.findByText("tv encendido / conocido")
    act(() => setModulos({ tv: false, seo: false }))
    expect(screen.getByText("tv apagado / conocido")).toBeTruthy()
    expect(screen.getByText("algo apagado")).toBeTruthy()
  })

  it("reiniciar (cierre de sesión) vuelve a pedir y vuelve a encender todo", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({ modulo_tv: false } as ConfiguracionGeneral)
    render(<Sonda />)
    await screen.findByText("tv apagado / conocido")
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({} as ConfiguracionGeneral)
    act(() => reiniciarModulos())
    expect(screen.getByText("tv encendido / desconocido")).toBeTruthy()
    await screen.findByText("tv encendido / conocido")
    expect(getConfiguracionGeneral).toHaveBeenCalledTimes(2)
  })

  it("una respuesta vieja de antes del reinicio no pisa el estado", async () => {
    let resolver: (c: ConfiguracionGeneral) => void = () => {}
    vi.mocked(getConfiguracionGeneral).mockReturnValueOnce(
      new Promise<ConfiguracionGeneral>((r) => {
        resolver = r
      }),
    )
    render(<Sonda />)
    act(() => reiniciarModulos())
    await act(async () => {
      resolver({ modulo_tv: false } as ConfiguracionGeneral)
    })
    await waitFor(() => expect(screen.getByText(/conocido/)).toBeTruthy())
    expect(screen.getByText("tv encendido / conocido")).toBeTruthy()
  })

  it("comparte una sola lectura con useUsaPilares", async () => {
    function Ambos() {
      useUsaPilares()
      return <Sonda />
    }
    render(<Ambos />)
    await screen.findByText("tv encendido / conocido")
    expect(getConfiguracionGeneral).toHaveBeenCalledTimes(1)
  })
})
