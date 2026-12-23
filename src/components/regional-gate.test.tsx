import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { useEffect, useRef } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { RegionalGate } from "@/components/regional-gate"
import { getConfiguracionGeneral } from "@/lib/config-api"
import { formatMoney } from "@/lib/regional"
import { leerRegional, setRegional } from "@/lib/regional-store"
import { PRUEBA_COLOMBIA, PRUEBA_ESPANA, PRUEBA_PERU, sinRegional } from "@/test/regional"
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

  it("otra empresa en la misma sesión: nunca ve lo de la anterior, ni su respuesta tardía", async () => {
    guardar("org-1", PRUEBA_COLOMBIA)
    const lecturaA = respuesta<ConfiguracionGeneral>()
    const lecturaB = respuesta<ConfiguracionGeneral>()
    vi.mocked(getConfiguracionGeneral).mockReturnValueOnce(lecturaA.promesa).mockReturnValueOnce(lecturaB.promesa)
    render(
      <RegionalGate>
        <Monto />
      </RegionalGate>,
    )
    expect(screen.getByText("$1.235")).toBeTruthy()
    act(() => useAuthStore.setState({ perfil: { id: "u2", organizacion_id: "org-2" } as Perfil }))
    expect(screen.queryByText(/\$/)).toBeNull()
    expect(screen.getByRole("status", { name: "Cargando" })).toBeTruthy()
    await act(async () => lecturaA.resolver({ ...PRUEBA_PERU } as unknown as ConfiguracionGeneral))
    expect(screen.queryByText(/S\//)).toBeNull()
    expect(screen.queryByText(/\$/)).toBeNull()
    expect(JSON.parse(localStorage.getItem(CLAVE) ?? "{}").regional).not.toEqual(PRUEBA_PERU)
    await act(async () => lecturaB.resolver({ ...PRUEBA_ESPANA } as unknown as ConfiguracionGeneral))
    expect(await screen.findByText("€1.234,50")).toBeTruthy()
    expect(JSON.parse(localStorage.getItem(CLAVE) ?? "{}")).toEqual({ organizacion_id: "org-2", regional: PRUEBA_ESPANA })
  })

  it("si la lectura de la otra empresa falla, es Ecuador, nunca la anterior", async () => {
    guardar("org-1", PRUEBA_COLOMBIA)
    vi.mocked(getConfiguracionGeneral).mockReturnValueOnce(new Promise(() => {})).mockRejectedValueOnce(new Error("x"))
    render(
      <RegionalGate>
        <Monto />
      </RegionalGate>,
    )
    expect(screen.getByText("$1.235")).toBeTruthy()
    act(() => useAuthStore.setState({ perfil: { id: "u2", organizacion_id: "org-2" } as Perfil }))
    expect(await screen.findByText("$1.234,50")).toBeTruthy()
  })

  it("sin empresa conocida y luego una: también se reinicia", async () => {
    act(() => useAuthStore.setState({ perfil: null }))
    vi.mocked(getConfiguracionGeneral).mockRejectedValueOnce(new Error("x")).mockReturnValueOnce(new Promise(() => {}))
    render(
      <RegionalGate>
        <Monto />
      </RegionalGate>,
    )
    expect(await screen.findByText("$1.234,50")).toBeTruthy()
    act(() => useAuthStore.setState({ perfil: { id: "u2", organizacion_id: "org-2" } as Perfil }))
    expect(screen.queryByText(/\$/)).toBeNull()
  })

  it("cerrar sesión borra lo guardado y vuelve a no saber", () => {
    guardar("org-1", PRUEBA_COLOMBIA)
    sinRegional()
    expect(localStorage.getItem(CLAVE)).toBeNull()
    expect(leerRegional().pais).toBe("EC")
  })
})

describe("RegionalGate sin respuesta", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("tras 8 s sin respuesta y sin nada guardado sigue con Ecuador, y aplica la respuesta tardía", async () => {
    vi.useFakeTimers()
    const lectura = respuesta<ConfiguracionGeneral>()
    vi.mocked(getConfiguracionGeneral).mockReturnValue(lectura.promesa)
    render(
      <RegionalGate>
        <Monto />
      </RegionalGate>,
    )
    await act(async () => void vi.advanceTimersByTime(7_900))
    expect(screen.queryByText(/\$/)).toBeNull()
    await act(async () => void vi.advanceTimersByTime(200))
    expect(screen.getByText("$1.234,50")).toBeTruthy()
    await act(async () => lectura.resolver({ ...PRUEBA_PERU } as unknown as ConfiguracionGeneral))
    expect(screen.getByText("S/1,234.50")).toBeTruthy()
  })

  it("la respuesta tardía no pisa algo más nuevo", async () => {
    vi.useFakeTimers()
    const lectura = respuesta<ConfiguracionGeneral>()
    vi.mocked(getConfiguracionGeneral).mockReturnValue(lectura.promesa)
    render(
      <RegionalGate>
        <Monto />
      </RegionalGate>,
    )
    await act(async () => void vi.advanceTimersByTime(8_100))
    act(() => setRegional(PRUEBA_COLOMBIA))
    await act(async () => lectura.resolver({ ...PRUEBA_PERU } as unknown as ConfiguracionGeneral))
    expect(screen.getByText("$1.235")).toBeTruthy()
  })

  it("tras una primera lectura fallida y nada guardado, reintenta una vez a los 15 s", async () => {
    vi.useFakeTimers()
    vi.mocked(getConfiguracionGeneral)
      .mockRejectedValueOnce(new Error("x"))
      .mockResolvedValueOnce({ ...PRUEBA_PERU } as unknown as ConfiguracionGeneral)
    render(
      <RegionalGate>
        <Monto />
      </RegionalGate>,
    )
    await act(async () => {})
    expect(screen.getByText("$1.234,50")).toBeTruthy()
    await act(async () => void vi.advanceTimersByTime(15_100))
    expect(screen.getByText("S/1,234.50")).toBeTruthy()
    expect(getConfiguracionGeneral).toHaveBeenCalledTimes(2)
    await act(async () => void vi.advanceTimersByTime(60_000))
    expect(getConfiguracionGeneral).toHaveBeenCalledTimes(2)
  })

  it("tras una primera lectura que nunca responde, el reintento hace una petición nueva en vez de unirse a la colgada", async () => {
    vi.useFakeTimers()
    vi.mocked(getConfiguracionGeneral)
      .mockReturnValueOnce(new Promise(() => {}))
      .mockResolvedValueOnce({ ...PRUEBA_PERU } as unknown as ConfiguracionGeneral)
    render(
      <RegionalGate>
        <Monto />
      </RegionalGate>,
    )
    await act(async () => void vi.advanceTimersByTime(8_100))
    expect(screen.getByText("$1.234,50")).toBeTruthy()
    await act(async () => void vi.advanceTimersByTime(15_100))
    expect(getConfiguracionGeneral).toHaveBeenCalledTimes(2)
    expect(screen.getByText("S/1,234.50")).toBeTruthy()
  })

  it("cerrar sesión cancela el reintento", async () => {
    vi.useFakeTimers()
    vi.mocked(getConfiguracionGeneral).mockRejectedValue(new Error("x"))
    render(
      <RegionalGate>
        <Monto />
      </RegionalGate>,
    )
    await act(async () => {})
    act(() => sinRegional())
    await act(async () => void vi.advanceTimersByTime(60_000))
    expect(getConfiguracionGeneral).toHaveBeenCalledTimes(1)
  })
})
