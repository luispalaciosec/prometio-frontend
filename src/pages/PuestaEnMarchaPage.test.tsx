import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { Fragment, useEffect, useState } from "react"
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AppRoutes } from "@/App"
import { ArmazonPaso } from "@/components/puesta-en-marcha/ArmazonPaso"
import { ThemeProvider } from "@/components/theme-provider"
import { usePasoActual } from "@/hooks/use-paso-actual"
import { ApiError } from "@/lib/api-client"
import { reiniciarModulos } from "@/lib/modulos-store"
import { reiniciarPuestaEnMarcha } from "@/lib/puesta-en-marcha-store"
import { useAuthStore } from "@/store/auth-store"
import { estadoPuesta, puestaInactiva, todoListo } from "@/test/puesta-en-marcha"
import type { EstadoPuestaEnMarcha } from "@/types/puesta-en-marcha"
import type { Perfil } from "@/types/perfil"

const apiFetch = vi.hoisted(() => vi.fn())
const guardarDatos = vi.hoisted(() => vi.fn())

vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiFetch,
}))
vi.mock("@/pages/HomePage", () => ({ HomePage: () => <p>pagina inicio</p> }))

// Pasos de prueba: aquí importan el armazón y la navegación, no lo que pregunta cada paso.
vi.mock("@/components/puesta-en-marcha/registro-pasos", async (original) => {
  const real = await original<typeof import("@/components/puesta-en-marcha/registro-pasos")>()
  function PasoSimple() {
    const [texto, setTexto] = useState("")
    const { paso } = usePasoActual()
    return (
      <ArmazonPaso
        titulo={`Pantalla ${paso}`}
        ayuda="Para qué sirve."
        sinCambios="se queda como está."
        alContinuar={() => guardarDatos(texto)}
        confirmacion={paso === "equipo" ? { solo_yo: true } : undefined}
      >
        <input aria-label="Campo" value={texto} onChange={(e) => setTexto(e.target.value)} />
      </ArmazonPaso>
    )
  }
  function PasoDosPartes() {
    const { parte } = usePasoActual(2)
    return (
      <ArmazonPaso
        titulo={`Empresa ${parte}`}
        ayuda="Para qué sirve."
        sinCambios="se queda como está."
        alContinuar={() => guardarDatos(`parte ${parte}`)}
        parte={parte}
        partes={2}
      >
        <p>contenido</p>
      </ArmazonPaso>
    )
  }
  const claves = Object.keys(real.REGISTRO_PASOS) as (keyof typeof real.REGISTRO_PASOS)[]
  return {
    REGISTRO_PASOS: Object.fromEntries(
      claves.map((clave) => [
        clave,
        { ...real.REGISTRO_PASOS[clave], Componente: clave === "empresa" ? PasoDosPartes : PasoSimple },
      ]),
    ),
  }
})

let servidor: EstadoPuestaEnMarcha
let patch: (clave: string, cuerpo: Record<string, unknown>) => Promise<EstadoPuestaEnMarcha>
let ir: (ruta: string) => void = () => {}

function Ubicacion() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    ir = navigate
  })
  return <output data-testid="url">{pathname + search}</output>
}
const url = () => screen.getByTestId("url").textContent
const envios = () => apiFetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "PATCH")
const continuar = () => screen.getByRole("button", { name: "Guardar y continuar" })
const despues = () => screen.getByRole("button", { name: "Lo hago después" })

let remontar: () => void = () => {}
function Remontable() {
  const [n, setN] = useState(0)
  useEffect(() => {
    remontar = () => setN((x) => x + 1)
  }, [])
  return (
    <Fragment key={n}>
      <AppRoutes />
    </Fragment>
  )
}

function montar(ruta: string, equipo: Perfil["equipo"] = "administrativo") {
  useAuthStore.setState({
    session: { user: { id: "p1" } } as never,
    user: { id: "p1" } as never,
    perfil: { id: "p1", equipo, nombre_completo: "Ana", email: "a@x.com", rol_ventas: null } as Perfil,
    loading: false,
  })
  render(
    <ThemeProvider defaultTheme="light" storageKey="test-theme">
      <MemoryRouter initialEntries={[ruta]}>
        <Remontable />
        <Ubicacion />
      </MemoryRouter>
    </ThemeProvider>,
  )
}

beforeEach(() => {
  apiFetch.mockReset()
  guardarDatos.mockReset()
  guardarDatos.mockResolvedValue(undefined)
  reiniciarModulos()
  reiniciarPuestaEnMarcha()
  servidor = estadoPuesta({ uso: "listo" })
  patch = async (clave, cuerpo) => {
    const estados = Object.fromEntries(servidor.pasos.map((p) => [p.clave, p.estado]))
    servidor = estadoPuesta({ ...estados, [clave]: cuerpo.estado === "confirmado" ? "listo" : "despues" })
    return servidor
  }
  apiFetch.mockImplementation((path: string, init?: RequestInit) => {
    if (path === "/puesta-en-marcha") return Promise.resolve(servidor)
    if (path.startsWith("/puesta-en-marcha/")) {
      return patch(path.split("/")[2], JSON.parse(String(init?.body)) as Record<string, unknown>)
    }
    return Promise.resolve(path === "/config/general" ? {} : [])
  })
})

describe("quién entra", () => {
  it("una empresa que no usa el asistente vuelve al inicio", async () => {
    servidor = puestaInactiva()
    montar("/puesta-en-marcha")
    expect(await screen.findByText("pagina inicio")).toBeTruthy()
    expect(url()).toBe("/")
  })

  it("ventas vuelve al inicio sin pedir el dato", async () => {
    montar("/puesta-en-marcha", "ventas")
    expect(await screen.findByText("pagina inicio")).toBeTruthy()
    expect(apiFetch.mock.calls.some(([path]) => String(path).startsWith("/puesta-en-marcha"))).toBe(false)
  })

  it("si no se puede leer, lo dice y deja reintentar", async () => {
    const bien = apiFetch.getMockImplementation()!
    apiFetch.mockImplementation((path: string) =>
      path === "/puesta-en-marcha" ? Promise.reject(new ApiError(503, "x")) : bien(path),
    )
    montar("/puesta-en-marcha")
    const reintentar = await screen.findByRole("button", { name: "Reintentar" })
    apiFetch.mockImplementation(bien)
    fireEvent.click(reintentar)
    expect(await screen.findByRole("heading", { name: "Empresa 1" })).toBeTruthy()
  })
})

describe("el paso vive en la dirección", () => {
  it.each(["/puesta-en-marcha", "/puesta-en-marcha?paso=inventado"])("%s abre el siguiente", async (ruta) => {
    montar(ruta)
    expect(await screen.findByRole("heading", { name: "Empresa 1" })).toBeTruthy()
    expect(url()).toBe("/puesta-en-marcha?paso=empresa")
  })

  it("abre el paso y la parte pedidos; una parte que no existe cae en la última", async () => {
    montar("/puesta-en-marcha?paso=empresa&parte=9")
    expect(await screen.findByRole("heading", { name: "Empresa 2" })).toBeTruthy()
  })

  it("la lista marca el paso actual, dice el estado con texto y deja saltar", async () => {
    servidor = estadoPuesta({ uso: "listo", marca: "despues" })
    montar("/puesta-en-marcha")
    const lista = await screen.findByRole("navigation", { name: "Pasos de la puesta en marcha" })
    const enlaces = within(lista).getAllByRole("link")
    expect(enlaces).toHaveLength(10)
    expect(enlaces.filter((e) => e.getAttribute("aria-current") === "step")).toEqual([enlaces[1]])
    expect(enlaces[0].textContent).toContain("Listo")
    expect(enlaces[1].textContent).toContain("Falta revisarlo.")
    expect(enlaces[2].textContent).toContain("Para después")
    fireEvent.click(within(lista).getByRole("link", { name: /Tu meta/ }))
    expect(await screen.findByRole("heading", { name: "Pantalla meta" })).toBeTruthy()
    expect(url()).toBe("/puesta-en-marcha?paso=meta")
  })

  it("con todo listo se puede volver a un paso, y sin paso muestra el final", async () => {
    servidor = todoListo()
    montar("/puesta-en-marcha")
    expect(await screen.findByRole("heading", { name: "Terminaste la puesta en marcha" })).toBeTruthy()
    fireEvent.click(screen.getByRole("link", { name: /Tu marca/ }))
    expect(await screen.findByRole("heading", { name: "Pantalla marca" })).toBeTruthy()
  })
})

describe("guardar y continuar", () => {
  it("guarda los datos, confirma, avanza y lleva el foco al título", async () => {
    montar("/puesta-en-marcha?paso=equipo")
    fireEvent.change(await screen.findByLabelText("Campo"), { target: { value: "hola" } })
    fireEvent.click(continuar())
    const titulo = await screen.findByRole("heading", { name: "Pantalla leads" })
    expect(guardarDatos).toHaveBeenCalledWith("hola")
    expect(envios()).toHaveLength(1)
    expect(envios()[0][0]).toBe("/puesta-en-marcha/equipo")
    expect(JSON.parse(envios()[0][1].body)).toEqual({ estado: "confirmado", solo_yo: true })
    expect(url()).toBe("/puesta-en-marcha?paso=leads")
    expect(document.activeElement).toBe(titulo)
    expect(screen.getByText("Vas 2 de 10")).toBeTruthy()
  })

  it("solo la última parte confirma el paso", async () => {
    montar("/puesta-en-marcha?paso=empresa")
    await screen.findByRole("heading", { name: "Empresa 1" })
    fireEvent.click(continuar())
    const titulo = await screen.findByRole("heading", { name: "Empresa 2" })
    expect(url()).toBe("/puesta-en-marcha?paso=empresa&parte=2")
    expect(document.activeElement).toBe(titulo)
    expect(envios()).toHaveLength(0)
    fireEvent.click(continuar())
    await screen.findByRole("heading", { name: "Pantalla marca" })
    expect(guardarDatos.mock.calls).toEqual([["parte 1"], ["parte 2"]])
    expect(envios()).toHaveLength(1)
  })

  it("si falla al guardar conserva lo escrito, muestra el error y no confirma ni avanza", async () => {
    guardarDatos.mockRejectedValue(new ApiError(422, "Ese nombre no sirve."))
    montar("/puesta-en-marcha?paso=marca")
    fireEvent.change(await screen.findByLabelText("Campo"), { target: { value: "hola" } })
    fireEvent.click(continuar())
    expect((await screen.findByRole("alert")).textContent).toBe("Ese nombre no sirve.")
    expect((screen.getByLabelText("Campo") as HTMLInputElement).value).toBe("hola")
    expect(envios()).toHaveLength(0)
    expect(url()).toBe("/puesta-en-marcha?paso=marca")
    guardarDatos.mockResolvedValue(undefined)
    fireEvent.click(continuar())
    await screen.findByRole("heading", { name: "Pantalla modulos" })
  })

  it("si falla la confirmación tampoco avanza; sin red el error se entiende", async () => {
    patch = () => Promise.reject(new TypeError("Failed to fetch"))
    montar("/puesta-en-marcha?paso=marca")
    await screen.findByLabelText("Campo")
    fireEvent.click(continuar())
    expect((await screen.findByRole("alert")).textContent).toBe(
      "No se pudo guardar. Revisa tu conexión e intenta de nuevo.",
    )
    expect(url()).toBe("/puesta-en-marcha?paso=marca")
  })

  it("si el servidor dice que al paso le falta algo, se queda y lo dice", async () => {
    patch = async () => ({
      ...servidor,
      pasos: servidor.pasos.map((p) =>
        p.clave === "servicios" ? { ...p, motivo: "Agrega al menos un servicio." } : p,
      ),
    })
    montar("/puesta-en-marcha?paso=servicios")
    await screen.findByLabelText("Campo")
    fireEvent.click(continuar())
    expect((await screen.findByRole("alert")).textContent).toBe("Agrega al menos un servicio.")
    expect(url()).toBe("/puesta-en-marcha?paso=servicios")
  })

  it("doble clic envía una sola vez y mientras tanto no deja posponer", async () => {
    let soltar: () => void = () => {}
    guardarDatos.mockReturnValue(new Promise<void>((r) => (soltar = r)))
    montar("/puesta-en-marcha?paso=marca")
    await screen.findByLabelText("Campo")
    const boton = continuar()
    fireEvent.click(boton)
    fireEvent.click(boton)
    fireEvent.click(despues())
    expect(screen.getByRole("button", { name: "Guardando…" })).toBe(boton)
    await act(async () => soltar())
    await screen.findByRole("heading", { name: "Pantalla modulos" })
    expect(guardarDatos).toHaveBeenCalledTimes(1)
    expect(envios()).toHaveLength(1)
  })

  it("si la persona se fue a otro paso mientras guardaba, no la mueve", async () => {
    let soltar: () => void = () => {}
    guardarDatos.mockReturnValue(new Promise<void>((r) => (soltar = r)))
    montar("/puesta-en-marcha?paso=marca")
    await screen.findByLabelText("Campo")
    fireEvent.click(continuar())
    act(() => ir("/puesta-en-marcha?paso=meta"))
    await act(async () => soltar())
    await waitFor(() => expect(envios()).toHaveLength(1))
    expect(url()).toBe("/puesta-en-marcha?paso=meta")
  })

  it("si se fue a otra pantalla mientras guardaba, no la trae de vuelta", async () => {
    let soltar: () => void = () => {}
    guardarDatos.mockReturnValue(new Promise<void>((r) => (soltar = r)))
    montar("/puesta-en-marcha?paso=marca")
    await screen.findByLabelText("Campo")
    fireEvent.click(continuar())
    act(() => ir("/"))
    await act(async () => soltar())
    await waitFor(() => expect(envios()).toHaveLength(1))
    expect(url()).toBe("/")
  })

  it("si la app se vuelve a montar mientras guarda (cambio de moneda), igual confirma y avanza", async () => {
    guardarDatos.mockImplementation(async () => {
      act(() => remontar())
    })
    montar("/puesta-en-marcha?paso=empresa&parte=2")
    await screen.findByRole("heading", { name: "Empresa 2" })
    fireEvent.click(continuar())
    expect(await screen.findByRole("heading", { name: "Pantalla marca" })).toBeTruthy()
    expect(envios()).toHaveLength(1)
  })

  it("al confirmar el último llega al final", async () => {
    servidor = { ...todoListo(), completado_en: null, listos: 9, siguiente: "meta" }
    servidor.pasos = servidor.pasos.map((p) => (p.clave === "meta" ? { ...p, estado: "pendiente" } : p))
    montar("/puesta-en-marcha")
    await screen.findByRole("heading", { name: "Pantalla meta" })
    fireEvent.click(continuar())
    expect(await screen.findByRole("heading", { name: "Terminaste la puesta en marcha" })).toBeTruthy()
    expect(url()).toBe("/puesta-en-marcha")
  })
})

describe("lo hago después", () => {
  it("avanza sin guardar los datos ni sumar", async () => {
    montar("/puesta-en-marcha?paso=marca")
    await screen.findByLabelText("Campo")
    fireEvent.click(despues())
    await screen.findByRole("heading", { name: "Pantalla modulos" })
    expect(guardarDatos).not.toHaveBeenCalled()
    expect(JSON.parse(envios()[0][1].body)).toEqual({ estado: "despues" })
    expect(screen.getByText("Vas 1 de 10")).toBeTruthy()
  })

  it("si es el único que falta, sale al inicio en vez de repetir la misma pantalla", async () => {
    servidor = { ...todoListo(), completado_en: null, listos: 9, siguiente: "meta" }
    servidor.pasos = servidor.pasos.map((p) => (p.clave === "meta" ? { ...p, estado: "despues" } : p))
    montar("/puesta-en-marcha")
    await screen.findByRole("heading", { name: "Pantalla meta" })
    fireEvent.click(despues())
    expect(await screen.findByText("pagina inicio")).toBeTruthy()
  })
})
