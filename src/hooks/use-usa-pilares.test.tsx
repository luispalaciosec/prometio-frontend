import { act, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useUsaPilares } from "@/hooks/use-usa-pilares"
import { getConfiguracionGeneral } from "@/lib/config-api"
import { reiniciarUsaPilares, setUsaPilares } from "@/lib/usa-pilares-store"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

vi.mock("@/lib/config-api", () => ({ getConfiguracionGeneral: vi.fn() }))

function Sonda() {
  return <p>{useUsaPilares() ? "con pilares" : "sin pilares"}</p>
}

describe("useUsaPilares", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    reiniciarUsaPilares()
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({
      usa_pilares: true,
    } as ConfiguracionGeneral)
  })

  it("responde con pilares mientras carga", () => {
    render(<Sonda />)
    expect(screen.getByText("con pilares")).toBeTruthy()
  })

  it("los componentes montados se actualizan cuando se llama setUsaPilares", async () => {
    render(<Sonda />)
    render(<Sonda />)
    await waitFor(() => expect(getConfiguracionGeneral).toHaveBeenCalledTimes(1))
    act(() => setUsaPilares(false))
    expect(screen.getAllByText("sin pilares")).toHaveLength(2)
    act(() => setUsaPilares(true))
    expect(screen.getAllByText("con pilares")).toHaveLength(2)
  })

  it("reiniciar (cierre de sesión) vuelve a pedir la configuración", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({
      usa_pilares: false,
    } as ConfiguracionGeneral)
    render(<Sonda />)
    await screen.findByText("sin pilares")
    act(() => reiniciarUsaPilares())
    expect(screen.getByText("con pilares")).toBeTruthy()
    await screen.findByText("sin pilares")
    expect(getConfiguracionGeneral).toHaveBeenCalledTimes(2)
  })
})

describe("useUsaPilares tras reinicio", () => {
  it("vuelve a pedir aunque el valor visible no cambie (con pilares -> con pilares)", async () => {
    reiniciarUsaPilares()
    vi.mocked(getConfiguracionGeneral).mockClear()
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({ usa_pilares: true } as ConfiguracionGeneral)
    render(<Sonda />)
    await waitFor(() => expect(getConfiguracionGeneral).toHaveBeenCalledTimes(1))
    await act(async () => {
      reiniciarUsaPilares()
    })
    await waitFor(() => expect(getConfiguracionGeneral).toHaveBeenCalledTimes(2))
  })
})
