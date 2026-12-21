import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { useEffect, useRef } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { RegionalGate } from "@/components/regional-gate"
import { getConfiguracionGeneral } from "@/lib/config-api"
import { formatMoney } from "@/lib/regional"
import { leerRegional, setRegional } from "@/lib/regional-store"
import { PRUEBA_COLOMBIA, PRUEBA_PERU, sinRegional } from "@/test/regional"
import { useAuthStore } from "@/store/auth-store"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"
import type { Perfil } from "@/types/perfil"

vi.mock("@/lib/config-api", () => ({ getConfiguracionGeneral: vi.fn() }))

const CLAVE = "prometio.regional"

function Monto() {
  return <p>{formatMoney(1234.5)}</p>
}

function guardar(organizacion: string, regional: object) {
  localStorage.setItem(CLAVE, JSON.stringify({ organizacion_id: organizacion, regional }))
}

function respuesta<T>() {
  let resolver!: (valor: T) => void
  let rechazar!: (error: unknown) => void
  const promesa = new Promise<T>((ok, mal) => {
    resolver = ok
    rechazar = mal
  })
  return { promesa, resolver, rechazar }
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  sinRegional()
  useAuthStore.setState({ perfil: { id: "u1", organizacion_id: "org-1" } as Perfil })
})

describe("RegionalGate", () => {
  it("no pinta montos mientras no sabe nada", () => {
    vi.mocked(getConfiguracionGeneral).mockReturnValue(new Promise(() => {}))
    render(
      <RegionalGate>
        <Monto />
      </RegionalGate>,
    )
    expect(screen.queryByText(/\$/)).toBeNull()
    expect(screen.getByRole("status", { name: "Cargando" })).toBeTruthy()
  })

  it("usa de inmediato el último valor guardado en este navegador y lo refresca de fondo", async () => {
    guardar("org-1", PRUEBA_COLOMBIA)
    const lectura = respuesta<ConfiguracionGeneral>()
    vi.mocked(getConfiguracionGeneral).mockReturnValue(lectura.promesa)
    render(
      <RegionalGate>
        <Monto />
      </RegionalGate>,
    )
    expect(screen.getByText("$1.235")).toBeTruthy()
    await act(async () => lectura.resolver({ ...PRUEBA_PERU } as unknown as ConfiguracionGeneral))
    expect(await screen.findByText("S/1,234.50")).toBeTruthy()
    expect(JSON.parse(localStorage.getItem(CLAVE) ?? "{}")).toEqual({ organizacion_id: "org-1", regional: PRUEBA_PERU })
  })

  it("el valor guardado de otra empresa nunca se usa", () => {
    guardar("org-2", PRUEBA_COLOMBIA)
    vi.mocked(getConfiguracionGeneral).mockReturnValue(new Promise(() => {}))
    render(
      <RegionalGate>
        <Monto />
      </RegionalGate>,
    )
    expect(screen.queryByText(/\$/)).toBeNull()
  })

  it("si la lectura falla y no hay valor guardado, es Ecuador", async () => {
    vi.mocked(getConfiguracionGeneral).mockRejectedValue(new Error("caído"))
    render(
      <RegionalGate>
        <Monto />
      </RegionalGate>,
    )
    expect(await screen.findByText("$1.234,50")).toBeTruthy()
  })

  it("si la lectura falla pero hay valor guardado, se queda con él", async () => {
    guardar("org-1", PRUEBA_COLOMBIA)
    vi.mocked(getConfiguracionGeneral).mockRejectedValue(new Error("caído"))
    render(
      <RegionalGate>
        <Monto />
      </RegionalGate>,
    )
    await waitFor(() => expect(getConfiguracionGeneral).toHaveBeenCalled())
    await act(async () => {})
    expect(screen.getByText("$1.235")).toBeTruthy()
  })

  it("una configuración sin las columnas, o sin fila, es Ecuador", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({} as ConfiguracionGeneral)
    render(
      <RegionalGate>
        <Monto />
      </RegionalGate>,
    )
    expect(await screen.findByText("$1.234,50")).toBeTruthy()
  })

  it("al llegar otro país, la pantalla ya montada cambia", async () => {
    guardar("org-1", { ...PRUEBA_COLOMBIA, pais: "EC", pais_nombre: "Ecuador", moneda: "USD" })
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({ ...PRUEBA_PERU } as unknown as ConfiguracionGeneral)
    render(
      <RegionalGate>
        <Monto />
      </RegionalGate>,
    )
    expect(await screen.findByText("S/1,234.50")).toBeTruthy()
  })

  it("una lectura vieja no pisa un valor guardado después", async () => {
    const lectura = respuesta<ConfiguracionGeneral>()
    vi.mocked(getConfiguracionGeneral).mockReturnValue(lectura.promesa)
    render(
      <RegionalGate>
        <Monto />
      </RegionalGate>,
    )
    act(() => setRegional(PRUEBA_PERU))
    expect(await screen.findByText("S/1,234.50")).toBeTruthy()
    await act(async () => lectura.resolver({ ...PRUEBA_COLOMBIA } as unknown as ConfiguracionGeneral))
    expect(screen.getByText("S/1,234.50")).toBeTruthy()
    expect(leerRegional().pais).toBe("PE")
  })

  it("si lo refrescado es igual a lo actual, no vuelve a montar la pantalla", async () => {
    guardar("org-1", PRUEBA_COLOMBIA)
    const lectura = respuesta<ConfiguracionGeneral>()
    vi.mocked(getConfiguracionGeneral).mockReturnValue(lectura.promesa)
    const montajes = vi.fn()

    function Formulario() {
      const una = useRef(false)
      useEffect(() => {
        if (!una.current) {
          una.current = true
          montajes()
        }
      }, [])
      return <input aria-label="nota" defaultValue="" />
    }

    render(
      <RegionalGate>
        <Formulario />
      </RegionalGate>,
    )
    fireEvent.change(screen.getByLabelText("nota"), { target: { value: "lo que escribía" } })
    await act(async () => lectura.resolver({ ...PRUEBA_COLOMBIA } as unknown as ConfiguracionGeneral))
    await act(async () => {})
    expect((screen.getByLabelText("nota") as HTMLInputElement).value).toBe("lo que escribía")
    expect(montajes).toHaveBeenCalledTimes(1)
  })

  it("cerrar sesión borra lo guardado y vuelve a no saber", () => {
    guardar("org-1", PRUEBA_COLOMBIA)
    sinRegional()
    expect(localStorage.getItem(CLAVE)).toBeNull()
    expect(leerRegional().pais).toBe("EC")
  })
})
