import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { Fragment, useEffect, useState } from "react"
import { BrowserRouter, MemoryRouter, useLocation, useNavigate } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AppRoutes } from "@/App"
import { ArmazonPaso } from "@/components/puesta-en-marcha/ArmazonPaso"
import { ThemeProvider } from "@/components/theme-provider"
import { usePasoActual } from "@/hooks/use-paso-actual"
import { ApiError } from "@/lib/api-client"
import { reiniciarModulos } from "@/lib/modulos-store"
import { leerEnvio, reiniciarPuestaEnMarcha, suscribirPuestaEnMarcha } from "@/lib/puesta-en-marcha-store"
import { useAuthStore } from "@/store/auth-store"
import { estadoPuesta, puestaInactiva, todoListo } from "@/test/puesta-en-marcha"
import { CLAVES_PASO, type EstadoPuestaEnMarcha } from "@/types/puesta-en-marcha"
import type { Perfil } from "@/types/perfil"

const apiFetch = vi.hoisted(() => vi.fn())
const guardarDatos = vi.hoisted(() => vi.fn())
const avisoError = vi.hoisted(() => vi.fn())

vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiFetch,
}))
vi.mock("sonner", async (original) => ({
  ...(await original<typeof import("sonner")>()),
  toast: { error: avisoError },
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
        sinGuardar={texto !== ""}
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

const soloListos = () => Object.fromEntries(CLAVES_PASO.map((clave) => [clave, "listo" as const]))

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

function montar(ruta: string, equipo: Perfil["equipo"] = "administrativo", enNavegador = false) {
  useAuthStore.setState({
    session: { user: { id: "p1" } } as never,
    user: { id: "p1" } as never,
    perfil: { id: "p1", equipo, nombre_completo: "Ana", email: "a@x.com", rol_ventas: null } as Perfil,
    loading: false,
  })
  const contenido = (
    <>
      <Remontable />
      <Ubicacion />
    </>
  )
  render(
    <ThemeProvider defaultTheme="light" storageKey="test-theme">
      {enNavegador ? (
        <BrowserRouter>{contenido}</BrowserRouter>
      ) : (
        <MemoryRouter initialEntries={[ruta]}>{contenido}</MemoryRouter>
      )}
    </ThemeProvider>,
  )
}

/** El aviso de salida mira la dirección y el historial de verdad, no los de `MemoryRouter`. */
function montarEnNavegador(ruta: string) {
  window.history.replaceState(null, "", ruta)
  montar(ruta, "administrativo", true)
}

/** Deja el guardado de los datos a medias hasta que la prueba decida cómo termina. */
function guardadoLento() {
  let soltar: () => void = () => {}
  let fallar: (error: Error) => void = () => {}
  guardarDatos.mockReturnValue(
    new Promise<void>((bien, mal) => {
      soltar = bien
      fallar = mal
    }),
  )
  return { soltar: () => act(async () => soltar()), fallar: (e: Error) => act(async () => fallar(e)) }
}

beforeEach(() => {
  apiFetch.mockReset()
  guardarDatos.mockReset()
  avisoError.mockReset()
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
    if (path.startsWith("/puesta-en-marcha/") && init?.method === "PATCH") {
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
    montar("/puesta-en-marcha?paso=meta")
    await screen.findByRole("heading", { name: "Pantalla meta" })
    fireEvent.click(despues())
    expect(await screen.findByText("pagina inicio")).toBeTruthy()
  })
})

describe("posponer no da vueltas", () => {
  it("con dos pospuestos y nada pendiente, posponer sale a Inicio", async () => {
    servidor = estadoPuesta({ ...soloListos(), marca: "despues", meta: "despues" })
    montar("/puesta-en-marcha?paso=marca")
    await screen.findByLabelText("Campo")
    fireEvent.click(despues())
    expect(await screen.findByText("pagina inicio")).toBeTruthy()
  })

  it("confirmar sí ofrece lo pospuesto", async () => {
    servidor = estadoPuesta({ ...soloListos(), marca: "despues", meta: "despues" })
    montar("/puesta-en-marcha?paso=marca")
    await screen.findByLabelText("Campo")
    fireEvent.click(continuar())
    expect(await screen.findByRole("heading", { name: "Pantalla meta" })).toBeTruthy()
  })

  it("posponer los diez los recorre una vez y termina en Inicio", async () => {
    servidor = estadoPuesta()
    montar("/puesta-en-marcha?paso=marca")
    const desde = CLAVES_PASO.indexOf("marca")
    for (const clave of [...CLAVES_PASO.slice(desde), ...CLAVES_PASO.slice(0, desde)]) {
      await screen.findByRole("heading", { name: clave === "empresa" ? "Empresa 1" : `Pantalla ${clave}` })
      fireEvent.click(despues())
    }
    expect(await screen.findByText("pagina inicio")).toBeTruthy()
    expect(envios()).toHaveLength(10)
    expect(new Set(envios().map(([path]) => path)).size).toBe(10)
  }, 15_000)
})

describe("salir con algo escrito", () => {
  const escribir = async () =>
    fireEvent.change(await screen.findByLabelText("Campo"), { target: { value: "hola" } })
  const pregunta = () => screen.findByRole("dialog", { name: "¿Salir sin guardar?" })
  const quedarse = async () => {
    fireEvent.click(screen.getByRole("button", { name: "Seguir editando" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect((screen.getByLabelText("Campo") as HTMLInputElement).value).toBe("hola")
  }
  const salir = () => fireEvent.click(screen.getByRole("button", { name: "Salir sin guardar" }))

  it("posponer pregunta: quedarse no envía nada, salir pospone", async () => {
    montarEnNavegador("/puesta-en-marcha?paso=marca")
    await escribir()
    fireEvent.click(despues())
    await pregunta()
    await quedarse()
    expect(envios()).toHaveLength(0)
    fireEvent.click(despues())
    await pregunta()
    salir()
    expect(await screen.findByRole("heading", { name: "Pantalla modulos" })).toBeTruthy()
    expect(JSON.parse(envios()[0][1].body)).toEqual({ estado: "despues" })
  })

  it("si posponer falla se queda con lo escrito y sigue preguntando", async () => {
    patch = () => Promise.reject(new ApiError(503, "Ahora no."))
    montarEnNavegador("/puesta-en-marcha?paso=marca")
    await escribir()
    fireEvent.click(despues())
    await pregunta()
    salir()
    expect((await screen.findByRole("alert")).textContent).toBe("Ahora no.")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    fireEvent.click(despues())
    await pregunta()
    await quedarse()
  })

  it("un enlace de la lista pregunta; al salir, el foco queda en el título del paso nuevo", async () => {
    montarEnNavegador("/puesta-en-marcha?paso=marca")
    await escribir()
    const enlace = screen.getByRole("link", { name: /Tu meta/ })
    enlace.focus()
    fireEvent.click(enlace)
    await pregunta()
    expect(url()).toBe("/puesta-en-marcha?paso=marca")
    await quedarse()
    fireEvent.click(screen.getByRole("link", { name: /Tu meta/ }))
    await pregunta()
    salir()
    const titulo = await screen.findByRole("heading", { name: "Pantalla meta" })
    // Al terminar de cerrarse, el diálogo podría devolver el foco a donde estaba.
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(document.activeElement).toBe(titulo)
  })

  it("salir por un enlace del menú que se queda en pantalla tampoco le quita el foco al título", async () => {
    servidor = estadoPuesta({ uso: "listo", empresa: "listo" })
    montarEnNavegador("/puesta-en-marcha?paso=meta")
    await escribir()
    const enlace = document.querySelector<HTMLAnchorElement>('a[href="/puesta-en-marcha"]')!
    enlace.focus()
    fireEvent.click(enlace)
    await pregunta()
    salir()
    const titulo = await screen.findByRole("heading", { name: "Pantalla marca" })
    // Al terminar de cerrarse, el diálogo podría devolver el foco a donde estaba.
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(document.activeElement).toBe(titulo)
  })

  it("Atrás pregunta", async () => {
    montarEnNavegador("/puesta-en-marcha?paso=marca")
    await screen.findByRole("heading", { name: "Pantalla marca" })
    act(() => ir("/puesta-en-marcha?paso=meta"))
    await screen.findByRole("heading", { name: "Pantalla meta" })
    await escribir()
    screen.getByLabelText("Campo").focus()
    await act(async () => window.history.back())
    await pregunta()
    await waitFor(() => expect(window.location.search).toBe("?paso=meta"))
    await quedarse()
    expect(document.activeElement).toBe(screen.getByLabelText("Campo"))
    await act(async () => window.history.back())
    await pregunta()
    await waitFor(() => expect(window.location.search).toBe("?paso=meta"))
    salir()
    const titulo = await screen.findByRole("heading", { name: "Pantalla marca" })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(document.activeElement).toBe(titulo)
  })

  it("guardar bien no pregunta, y sin cambios tampoco", async () => {
    montarEnNavegador("/puesta-en-marcha?paso=marca")
    await escribir()
    fireEvent.click(continuar())
    await screen.findByRole("heading", { name: "Pantalla modulos" })
    expect(screen.queryByRole("dialog")).toBeNull()
    fireEvent.click(screen.getByRole("link", { name: /Tu meta/ }))
    await screen.findByRole("heading", { name: "Pantalla meta" })
    expect(screen.queryByRole("dialog")).toBeNull()
  })
})

describe("mientras guarda", () => {
  it.each([
    ["continuar", continuar, "Pantalla modulos"],
    ["después", despues, "Pantalla modulos"],
  ])("al avanzar con «%s», los botones no se liberan hasta que cambia la pantalla", async (_, boton, siguiente) => {
    montar("/puesta-en-marcha?paso=marca")
    await screen.findByLabelText("Campo")
    const alLiberar: boolean[] = []
    const dejar = suscribirPuestaEnMarcha(() => {
      if (leerEnvio("marca/1").accion === null) {
        alLiberar.push(screen.queryByRole("heading", { name: "Pantalla marca" }) != null)
      }
    })
    fireEvent.click(boton())
    await screen.findByRole("heading", { name: siguiente })
    await waitFor(() => expect(alLiberar).toEqual([false]))
    dejar()
  })

  it("al volver con Atrás, la pantalla no quedó bloqueada", async () => {
    montarEnNavegador("/puesta-en-marcha?paso=marca")
    await screen.findByLabelText("Campo")
    for (const veces of [1, 2]) {
      fireEvent.click(continuar())
      await screen.findByRole("heading", { name: "Pantalla modulos" })
      expect(guardarDatos).toHaveBeenCalledTimes(veces)
      act(() => window.history.back())
      await screen.findByRole("heading", { name: "Pantalla marca" })
    }
  })

  it("al volver desde Inicio tampoco", async () => {
    servidor = estadoPuesta({ ...soloListos(), meta: "despues" })
    montarEnNavegador("/puesta-en-marcha?paso=meta")
    await screen.findByLabelText("Campo")
    fireEvent.click(despues())
    await screen.findByText("pagina inicio")
    act(() => window.history.back())
    await screen.findByRole("heading", { name: "Pantalla meta" })
    fireEvent.click(despues())
    await screen.findByText("pagina inicio")
    expect(envios()).toHaveLength(2)
  })

  it("si alContinuar responde false se queda, sin error y sin confirmar", async () => {
    guardarDatos.mockResolvedValue(false)
    montar("/puesta-en-marcha?paso=marca")
    await screen.findByLabelText("Campo")
    fireEvent.click(continuar())
    await waitFor(() => expect(guardarDatos).toHaveBeenCalled())
    expect(await screen.findByRole("button", { name: "Guardar y continuar" })).toBeTruthy()
    expect(envios()).toHaveLength(0)
    expect(screen.queryByRole("alert")).toBeNull()
    expect(url()).toBe("/puesta-en-marcha?paso=marca")
  })

  it("si la app se vuelve a montar, sigue bloqueado y el error se ve", async () => {
    const guardado = guardadoLento()
    montar("/puesta-en-marcha?paso=marca")
    await screen.findByLabelText("Campo")
    fireEvent.click(continuar())
    act(() => remontar())
    fireEvent.click(await screen.findByRole("button", { name: "Guardando…" }))
    fireEvent.click(despues())
    expect(guardarDatos).toHaveBeenCalledTimes(1)
    expect(envios()).toHaveLength(0)
    await guardado.fallar(new ApiError(422, "No se pudo."))
    expect(screen.getByRole("alert").textContent).toBe("No se pudo.")
    expect(continuar().getAttribute("aria-disabled")).toBe("false")
  })

  it("el error de una parte no sale en la otra: avisa con un toast", async () => {
    const guardado = guardadoLento()
    montar("/puesta-en-marcha?paso=empresa")
    await screen.findByRole("heading", { name: "Empresa 1" })
    fireEvent.click(continuar())
    act(() => ir("/puesta-en-marcha?paso=empresa&parte=2"))
    await screen.findByRole("heading", { name: "Empresa 2" })
    await guardado.fallar(new ApiError(422, "Ese nombre no sirve."))
    expect(screen.queryByRole("alert")).toBeNull()
    expect(avisoError).toHaveBeenCalledExactlyOnceWith("Empresa 1: Ese nombre no sirve.")
  })

  it("si la sesión cambia mientras guarda, no confirma con la nueva ni avisa", async () => {
    const guardado = guardadoLento()
    montar("/puesta-en-marcha?paso=marca")
    await screen.findByLabelText("Campo")
    fireEvent.click(continuar())
    act(() => reiniciarPuestaEnMarcha())
    expect(await screen.findByRole("button", { name: "Guardar y continuar" })).toBeTruthy()
    await guardado.soltar()
    expect(envios()).toHaveLength(0)
    expect(url()).toBe("/puesta-en-marcha?paso=marca")
  })
})

describe("foco", () => {
  it("la pantalla final lleva el foco a su título", async () => {
    servidor = { ...estadoPuesta({ ...soloListos(), meta: "pendiente" }) }
    montar("/puesta-en-marcha")
    await screen.findByRole("heading", { name: "Pantalla meta" })
    fireEvent.click(continuar())
    const titulo = await screen.findByRole("heading", { name: "Terminaste la puesta en marcha" })
    expect(document.activeElement).toBe(titulo)
  })

  it("elegir en la lista plegable el paso donde ya estás deja el foco en su botón", async () => {
    montar("/puesta-en-marcha?paso=marca")
    const boton = await screen.findByRole("button", { name: "Ver todos los pasos" })
    fireEvent.click(boton)
    const enlace = screen.getByRole("link", { name: /Tu marca/ })
    enlace.focus()
    fireEvent.click(enlace)
    expect(boton.getAttribute("aria-expanded")).toBe("false")
    expect(document.activeElement).toBe(boton)
  })

  it("salir por la lista plegable con algo escrito también la cierra", async () => {
    montarEnNavegador("/puesta-en-marcha?paso=marca")
    fireEvent.change(await screen.findByLabelText("Campo"), { target: { value: "hola" } })
    fireEvent.click(screen.getByRole("button", { name: "Ver todos los pasos" }))
    fireEvent.click(screen.getByRole("link", { name: /Tu meta/ }))
    fireEvent.click(await screen.findByRole("button", { name: "Salir sin guardar" }))
    await screen.findByRole("heading", { name: "Pantalla meta" })
    expect(await screen.findByRole("button", { name: "Ver todos los pasos" })).toBeTruthy()
  })
})
