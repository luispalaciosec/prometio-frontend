import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { AsistenteIA } from "@/components/cuenta/AsistenteIA"
import { ApiError } from "@/lib/api-client"
import { estadoIa, explicado, MIA } from "@/test/conexion-ia"
import { PRUEBA_JAPON, sinRegional, usarRegional } from "@/test/regional"

const apiFetch = vi.hoisted(() => vi.fn())
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiFetch,
}))
vi.mock("sonner", () => ({ toast }))

let leer: () => Promise<unknown>
let borrar: () => Promise<unknown>
let iniciar: () => Promise<unknown>
const inicios = () =>
  apiFetch.mock.calls.filter(([ruta]) => ruta === "/conexion-ia/iniciar").map(([, init]) => JSON.parse(init.body))
const lecturas = () => apiFetch.mock.calls.filter(([ruta, init]) => ruta === "/conexion-ia" && !init?.method)
const borrados = () => apiFetch.mock.calls.filter(([, init]) => init?.method === "DELETE").map(([ruta]) => ruta)

Element.prototype.scrollIntoView ??= () => {}

function montar(administra = false, entrada = "/cuenta") {
  return render(
    <MemoryRouter initialEntries={[entrada]}>
      <AsistenteIA administra={administra} />
    </MemoryRouter>,
  )
}
const titulo = () => screen.findByRole("heading", { name: "Tu asistente de IA" })
const texto = () => document.body.textContent ?? ""

beforeEach(() => {
  vi.clearAllMocks()
  leer = () => Promise.resolve(estadoIa())
  borrar = () => Promise.resolve(undefined)
  iniciar = () => Promise.resolve({ programa: "claude", vence_en: LEJOS })
  apiFetch.mockImplementation((ruta: string, init?: RequestInit) => {
    if (ruta === "/conexion-ia/iniciar") return iniciar()
    return init?.method === "DELETE" ? borrar() : leer()
  })
})
afterEach(() => sinRegional())

const LEJOS = "2099-01-01T01:05:00Z"
const en = (ms: number) => new Date(Date.now() + ms).toISOString()
const conectar = (nombre: string) => screen.findByRole("button", { name: nombre })

describe("encendida", () => {
  it("antes de empezar ofrece un botón por programa, sin dirección ni pasos, y dice qué se comparte", async () => {
    montar()
    expect(await conectar("Conectar Claude")).toBeTruthy()
    expect(await conectar("Conectar ChatGPT")).toBeTruthy()
    expect(screen.queryByText("https://api.ejemplo.com/mcp")).toBeNull()
    expect(texto()).not.toContain("Agregar conector personalizado")
    expect(texto()).not.toContain("Añadir servidor MCP personalizado")
    expect(texto()).toContain("No se envían costos ni márgenes, ni los campos de correo y teléfono.")
    expect(texto()).toContain("Las notas del equipo sí se envían")
    expect(texto()).toContain(
      "Podrán consultar lo mismo que tú ves en prometIO: ventas, metas, actividades, contactos, empresas, cotizaciones y alertas. No podrán crear, cambiar ni borrar nada.",
    )
    expect(texto()).toContain("Una conexión que pasa 30 días sin usarse se cierra sola.")
    expect(texto()).toContain(
      "Empieza siempre aquí: pulsa el botón del programa que quieres y tendrás 15 minutos para hacer esa conexión en tu computadora. Si Claude o ChatGPT te pide volver a dar permiso, empieza también desde aquí. Nadie tiene que enviarte un enlace para conectar.",
    )
  })

  it.each([
    ["claude", "Claude", "Agregar conector personalizado", "Añadir servidor", "https://claude.ai"],
    ["chatgpt", "ChatGPT", "Añadir servidor MCP personalizado", "Agregar conector", "https://chatgpt.com"],
  ])("al empezar con %s muestra la dirección, sus pasos y hasta qué hora", async (programa, nombre, suyo, ajeno, sitio) => {
    iniciar = () => Promise.resolve({ programa, vence_en: LEJOS })
    montar()
    const boton = await conectar(`Conectar ${nombre}`)
    boton.focus()
    fireEvent.click(boton)
    expect(await screen.findByText("https://api.ejemplo.com/mcp")).toBeTruthy()
    expect(inicios()).toEqual([{ programa }])
    expect(texto()).toContain(suyo)
    expect(texto()).not.toContain(ajeno)
    expect(texto()).toContain("¿Cuáles son mis ventas en curso?")
    expect(texto()).toContain("pueden variar")
    expect(screen.getByRole("link", { name: new RegExp(nombre, "i") }).getAttribute("href")).toBe(sitio)
    // Las 01:05 UTC son las 20:05 en Ecuador.
    expect(screen.getByText("Tienes 15 minutos, hasta las 20:05.")).toBeTruthy()
    expect(screen.getByRole("status").textContent).toBe(`Tienes hasta las 20:05 para conectar ${nombre}.`)
    expect(screen.getByText(`Conecta solo desde tu propio ${nombre}. No uses enlaces que te envíen.`)).toBeTruthy()
    expect(screen.queryByRole("button", { name: `Conectar ${nombre}` })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: nombre }))
    act(() => usarRegional(PRUEBA_JAPON))
    await screen.findByText("Tienes 15 minutos, hasta las 10:05.")
    // Al volver de la otra pestaña ya no le quedan 15.
    leer = () => Promise.resolve(estadoIa({ inicios: [{ programa: programa as "claude", vence_en: LEJOS }] }))
    fireEvent(document, new Event("visibilitychange"))
    await screen.findByText("Tienes hasta las 10:05.")
  })

  it.each([
    [
      "claude",
      "¿Ya habías agregado prometIO en Claude? No lo agregues otra vez: búscalo en «Plugins» y vuelve a conectarlo.",
      "Si tu empresa usa Claude Team, primero lo agrega quien administra Claude (el propietario). Después, cada persona conecta su cuenta.",
    ],
    [
      "chatgpt",
      "¿Ya habías agregado prometIO en ChatGPT? No lo agregues otra vez: búscalo en «Complementos» y vuelve a conectarlo.",
      "En los planes de empresa de ChatGPT, puede que lo tenga que agregar quien lo administra.",
    ],
  ])("antes de los pasos de %s: los planes y qué hacer si ya lo había agregado", async (programa, yaAgregado, planes) => {
    leer = () => Promise.resolve(estadoIa({ inicios: [{ programa: programa as "claude", vence_en: LEJOS }] }))
    montar()
    await screen.findByRole("button", { name: "Copiar" })
    const orden = [planes, yaAgregado, "Si es la primera vez, sigue estos pasos:", "¿Cuáles son mis ventas en curso?"].map((t) =>
      texto().indexOf(t),
    )
    expect(orden).not.toContain(-1)
    expect(orden).toEqual([...orden].sort((a, b) => a - b))
  })

  it("en ChatGPT elige OAuth antes de la casilla del riesgo, y dice a quién se envía lo que consulte", async () => {
    leer = () => Promise.resolve(estadoIa({ inicios: [{ programa: "chatgpt", vence_en: LEJOS }] }))
    montar()
    await screen.findByRole("button", { name: "Copiar" })
    const pasos = Array.from(document.querySelectorAll("ol > li"), (li) => li.textContent)
    expect(pasos[2]).toContain("En «Autenticación», elige «OAuth».")
    expect(pasos[3]).toBe(
      "Marca la casilla que dice que entiendes el riesgo. Con prometIO, ChatGPT solo puede consultar, no cambiar nada; lo que consulte se envía a OpenAI. Luego pulsa el botón para crear la conexión.",
    )
  })

  it("un error viejo no queda junto a los pasos, ni vuelve cuando se acaban", async () => {
    iniciar = () => Promise.reject(new TypeError("Failed to fetch"))
    montar()
    fireEvent.click(await conectar("Conectar Claude"))
    await screen.findByRole("alert")
    // El servidor sí lo había anotado.
    leer = () => Promise.resolve(estadoIa({ inicios: [{ programa: "claude", vence_en: LEJOS }] }))
    fireEvent(document, new Event("visibilitychange"))
    await screen.findByText("https://api.ejemplo.com/mcp")
    expect(screen.queryByRole("alert")).toBeNull()
    leer = () => Promise.resolve(estadoIa({ conexiones: [MIA] }))
    fireEvent(document, new Event("visibilitychange"))
    await conectar("Conectar otra vez Claude")
    expect(screen.queryByRole("alert")).toBeNull()
  })

  // Si un enlace pudiera empezarla, quien lo envía se quedaría con el permiso.
  it.each([
    "/cuenta",
    "/cuenta#asistente-ia",
    "/cuenta?programa=claude&iniciar=1&conectar=claude#asistente-ia",
    "/cuenta?solicitud=3f2b8c1e-0000-4000-8000-123456789abc",
  ])("solo empieza al pulsar el botón, nunca al abrir %s ni al volver a la pestaña", async (entrada) => {
    montar(false, entrada)
    const boton = await conectar("Conectar Claude")
    await act(async () => void fireEvent(document, new Event("visibilitychange")))
    expect(lecturas()).toHaveLength(2)
    expect(inicios()).toEqual([])
    fireEvent.click(boton)
    await screen.findByText("https://api.ejemplo.com/mcp")
    expect(inicios()).toEqual([{ programa: "claude" }])
  })

  it("con doble clic empieza una sola vez", async () => {
    let terminar: (valor: unknown) => void = () => {}
    iniciar = () => new Promise((listo) => (terminar = listo))
    montar()
    const boton = await conectar("Conectar Claude")
    fireEvent.click(boton)
    fireEvent.click(boton)
    expect(boton.getAttribute("aria-disabled")).toBe("true")
    expect(inicios()).toHaveLength(1)
    await act(async () => terminar({ programa: "claude", vence_en: LEJOS }))
    expect(screen.getByText("https://api.ejemplo.com/mcp")).toBeTruthy()
  })

  it.each([
    ["403", explicado(403, "La conexión está apagada."), "La conexión está apagada."],
    ["409", explicado(409, "Falta aplicar la migración 0119."), "Falta aplicar la migración 0119."],
    ["503", explicado(503, "No se pudo comprobar. Intenta de nuevo."), "No se pudo comprobar. Intenta de nuevo."],
    ["sin red", new TypeError("Failed to fetch"), "Revisa tu conexión a internet y prueba de nuevo."],
    ["404 de un servidor anterior", explicado(404, "Not Found"), "Tu prometIO todavía no admite esta conexión."],
  ])("si no se pudo empezar (%s) lo dice, no muestra los pasos y deja repetir", async (_caso, error, mensaje) => {
    iniciar = () => Promise.reject(error)
    montar()
    const boton = await conectar("Conectar Claude")
    boton.focus()
    fireEvent.click(boton)
    expect((await screen.findByRole("alert")).textContent).toBe(mensaje)
    expect(document.activeElement).toBe(boton)
    expect(screen.queryByText("https://api.ejemplo.com/mcp")).toBeNull()
    iniciar = () => Promise.resolve({ programa: "claude", vence_en: LEJOS })
    fireEvent.click(boton)
    await screen.findByText("https://api.ejemplo.com/mcp")
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("si ya tiene una conexión con ese programa, ofrece conectar otra vez", async () => {
    leer = () => Promise.resolve(estadoIa({ conexiones: [MIA] }))
    montar()
    expect((await conectar("Conectar otra vez Claude")).textContent).toBe("Conectar otra vez")
    expect(await conectar("Conectar ChatGPT")).toBeTruthy()
  })

  it("al recargar, el inicio vigente sigue a la vista", async () => {
    leer = () => Promise.resolve(estadoIa({ inicios: [{ programa: "chatgpt", vence_en: LEJOS }] }))
    montar()
    await screen.findByText("Tienes hasta las 20:05.")
    expect(texto()).toContain("Añadir servidor MCP personalizado")
    expect(await conectar("Conectar Claude")).toBeTruthy()
    // Nadie pulsó nada: el foco no se mueve.
    expect(document.activeElement).toBe(document.body)
  })

  it("cuando la conexión aparece, el inicio se cierra y el foco no se pierde", async () => {
    leer = () => Promise.resolve(estadoIa({ inicios: [{ programa: "claude", vence_en: LEJOS }] }))
    montar()
    const copiar = await screen.findByRole("button", { name: "Copiar" })
    copiar.focus()
    leer = () => Promise.resolve(estadoIa({ conexiones: [MIA], inicios: [] }))
    fireEvent(document, new Event("visibilitychange"))
    await conectar("Conectar otra vez Claude")
    expect(screen.queryByText("https://api.ejemplo.com/mcp")).toBeNull()
    expect(texto()).not.toContain("Se acabó el tiempo")
    expect(toast.success).toHaveBeenCalledWith("Claude ya está conectado.")
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Claude" }))
  })

  it("copia la dirección", async () => {
    leer = () => Promise.resolve(estadoIa({ inicios: [{ programa: "claude", vence_en: LEJOS }] }))
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText } }))
    try {
      montar()
      fireEvent.click(await screen.findByRole("button", { name: "Copiar" }))
      await screen.findByRole("button", { name: "Copiado" })
      expect(writeText).toHaveBeenCalledWith("https://api.ejemplo.com/mcp")
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("si el servidor dice que esta cuenta no puede, no ofrece los pasos", async () => {
    leer = () => Promise.resolve(estadoIa({ puede_conectar: false }))
    montar()
    await screen.findByText(/Tu cuenta no puede conectar un asistente/)
    expect(screen.queryByRole("button", { name: /^Conectar/ })).toBeNull()
  })
})

describe("si se acaba el tiempo", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  async function empezado() {
    const inicio = { programa: "claude" as const, vence_en: en(60_000) }
    leer = () => Promise.resolve(estadoIa({ inicios: [inicio] }))
    montar()
    ;(await screen.findByRole("button", { name: "Copiar" })).focus()
    return inicio
  }

  it("lo dice, retira los pasos y deja empezar de nuevo", async () => {
    await empezado()
    leer = () => Promise.resolve(estadoIa())
    await act(() => vi.advanceTimersByTimeAsync(61_000))
    await act(() => vi.advanceTimersByTimeAsync(5_000))
    expect(screen.getByText("Se acabó el tiempo.")).toBeTruthy()
    expect(screen.getByRole("status").textContent).toBe("Se acabó el tiempo para conectar Claude.")
    expect(screen.queryByText("https://api.ejemplo.com/mcp")).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Claude" }))
    fireEvent.click(screen.getByRole("button", { name: "Empezar de nuevo con Claude" }))
    await screen.findByText("https://api.ejemplo.com/mcp")
    expect(screen.queryByText("Se acabó el tiempo.")).toBeNull()
  })

  it("también si en ese momento no hay red", async () => {
    await empezado()
    leer = () => Promise.reject(new TypeError("Failed to fetch"))
    await act(() => vi.advanceTimersByTimeAsync(61_000))
    expect(screen.getByText("Se acabó el tiempo.")).toBeTruthy()
  })

  it("con el reloj de la computadora adelantado, manda el servidor", async () => {
    await empezado()
    await act(() => vi.advanceTimersByTimeAsync(61_000))
    expect(screen.queryByText("Se acabó el tiempo.")).toBeNull()
    expect(screen.getByText("https://api.ejemplo.com/mcp")).toBeTruthy()
    // Una espera entre lecturas, no un bucle.
    expect(lecturas().length).toBeLessThanOrEqual(3)
  })

  it("si conectó justo antes, no dice que se acabó", async () => {
    await empezado()
    leer = () => Promise.resolve(estadoIa({ conexiones: [MIA] }))
    await act(() => vi.advanceTimersByTimeAsync(61_000))
    expect(screen.queryByText("Se acabó el tiempo.")).toBeNull()
    expect(screen.getByRole("button", { name: "Conectar otra vez Claude" })).toBeTruthy()
  })
})

describe("si el inicio desaparece antes de su hora", () => {
  const TERMINADO = "Este intento ya terminó. Si Claude no aparece conectado, empieza de nuevo."
  const volver = () => act(async () => void fireEvent(document, new Event("visibilitychange")))

  beforeEach(async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    leer = () => Promise.resolve(estadoIa({ inicios: [{ programa: "claude", vence_en: en(600_000) }] }))
    montar()
    ;(await screen.findByRole("button", { name: "Copiar" })).focus()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("entre «Permitir» y la conexión espera unos segundos y la anuncia", async () => {
    leer = () => Promise.resolve(estadoIa())
    await volver()
    await volver()
    expect(texto()).not.toContain("Este intento ya terminó")
    expect(screen.getByText("https://api.ejemplo.com/mcp")).toBeTruthy()
    leer = () => Promise.resolve(estadoIa({ conexiones: [MIA] }))
    await act(() => vi.advanceTimersByTimeAsync(5_000))
    expect(toast.success).toHaveBeenCalledWith("Claude ya está conectado.")
    expect(screen.getByRole("button", { name: "Conectar otra vez Claude" })).toBeTruthy()
  })

  it("si sigue sin aparecer, dice que el intento terminó y deja empezar de nuevo", async () => {
    leer = () => Promise.resolve(estadoIa())
    await volver()
    await act(() => vi.advanceTimersByTimeAsync(5_000))
    expect(screen.getByText(TERMINADO, { selector: "li p" })).toBeTruthy()
    expect(screen.getByRole("status").textContent).toBe(TERMINADO)
    expect(screen.queryByText("https://api.ejemplo.com/mcp")).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Claude" }))
    // Ya no pregunta más, y volver a la pestaña no lo borra ni le cambia el motivo.
    const antes = lecturas().length
    await act(() => vi.advanceTimersByTimeAsync(700_000))
    expect(lecturas()).toHaveLength(antes)
    leer = () => Promise.reject(new TypeError("Failed to fetch"))
    await volver()
    expect(screen.getByText(TERMINADO, { selector: "li p" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Empezar de nuevo con Claude" }))
    await screen.findByText("https://api.ejemplo.com/mcp")
    expect(texto()).not.toContain("Este intento ya terminó")
  })

  it("si la conexión aparece más tarde, deja de decirlo", async () => {
    leer = () => Promise.resolve(estadoIa())
    await volver()
    await act(() => vi.advanceTimersByTimeAsync(5_000))
    leer = () => Promise.resolve(estadoIa({ conexiones: [MIA] }))
    await volver()
    expect(texto()).not.toContain(TERMINADO)
    expect(screen.getByRole("button", { name: "Conectar otra vez Claude" })).toBeTruthy()
  })

  it("sin red mientras espera, no pregunta sin parar", async () => {
    leer = () => Promise.resolve(estadoIa())
    await volver()
    const antes = lecturas().length
    leer = () => Promise.reject(new TypeError("Failed to fetch"))
    await act(() => vi.advanceTimersByTimeAsync(30_000))
    expect(lecturas().length - antes).toBeLessThanOrEqual(3)
    expect(texto()).not.toContain("Este intento ya terminó")
  })
})

describe("al llegar desde la pantalla de permiso", () => {
  it("el foco va al título, también mientras carga, y sigue ahí al terminar", async () => {
    let terminar: (valor: unknown) => void = () => {}
    leer = () => new Promise((listo) => (terminar = listo))
    const mover = vi.spyOn(Element.prototype, "scrollIntoView")
    montar(false, "/cuenta#asistente-ia")
    expect(screen.getByRole("status").textContent).toBe("Leyendo el estado…")
    expect(document.activeElement).toBe(await titulo())
    mover.mockClear()
    await act(async () => terminar(estadoIa()))
    await conectar("Conectar Claude")
    expect(document.activeElement).toBe(await titulo())
    // La sección creció: el título vuelve arriba.
    expect(mover).toHaveBeenCalledTimes(1)
    mover.mockRestore()
  })

  it("sin esa dirección no mueve el foco", async () => {
    montar()
    await conectar("Conectar Claude")
    expect(document.activeElement).toBe(document.body)
  })
})

describe("apagada", () => {
  beforeEach(() => {
    leer = () => Promise.resolve(estadoIa({ encendida: false }))
  })

  it("a quien administra le da el enlace para encenderla", async () => {
    montar(true)
    const enlace = await screen.findByRole("link", { name: "Encender en Conectores" })
    expect(enlace.getAttribute("href")).toBe("/configuracion/conectores")
    expect(screen.queryByRole("button", { name: /^Conectar/ })).toBeNull()
  })

  it("a ventas le dice a quién pedírselo", async () => {
    montar()
    await screen.findByText(/Pídele a quien administra que la encienda/)
    expect(screen.queryByRole("link")).toBeNull()
    expect(texto()).not.toContain("30 días")
  })

  it("las conexiones que ya tenía se ven en pausa y se pueden quitar", async () => {
    leer = () => Promise.resolve(estadoIa({ encendida: false, conexiones: [MIA] }))
    montar()
    expect(await screen.findByText("En pausa")).toBeTruthy()
    expect(texto()).toContain(
      "Tu conexión está en pausa. Si pasan 30 días desde la última vez que la usaste, tendrás que conectar de nuevo.",
    )
    expect(screen.getByRole("button", { name: "Desconectar Claude" })).toBeTruthy()
  })
})

describe("lectura", () => {
  it("con un servidor sin la ruta la sección no sale", async () => {
    leer = () => Promise.reject(new ApiError(404, "Not Found"))
    const { container } = montar()
    await waitFor(() => expect(container.textContent).toBe(""))
  })

  it("mientras lee, lo anuncia", async () => {
    leer = () => new Promise(() => {})
    montar()
    expect((await screen.findByRole("status")).textContent).toBe("Leyendo el estado…")
  })

  it("un 404 posterior no borra lo que ya se veía", async () => {
    leer = () => Promise.resolve(estadoIa({ conexiones: [MIA] }))
    montar()
    await screen.findByRole("button", { name: "Desconectar Claude" })
    leer = () => Promise.reject(new ApiError(404, "Not Found"))
    await act(async () => {
      fireEvent(document, new Event("visibilitychange"))
    })
    expect(lecturas()).toHaveLength(2)
    expect(screen.getByRole("button", { name: "Desconectar Claude" })).toBeTruthy()
  })

  it("si falla lo dice, sin texto técnico, y deja reintentar sin perder el foco", async () => {
    leer = () => Promise.reject(new TypeError("Failed to fetch"))
    montar()
    const boton = await screen.findByRole("button", { name: "Reintentar" })
    expect(texto()).toContain("Revisa tu conexión a internet")
    expect(texto()).not.toContain("Failed to fetch")
    leer = () => Promise.resolve(estadoIa())
    boton.focus()
    fireEvent.click(boton)
    await screen.findByRole("button", { name: "Conectar Claude" })
    expect(document.activeElement).toBe(await titulo())
  })

  it("al volver a la pestaña trae la conexión recién hecha; si esa lectura falla, no borra lo que se veía", async () => {
    montar()
    await screen.findByRole("button", { name: "Conectar Claude" })
    leer = () => Promise.resolve(estadoIa({ conexiones: [MIA] }))
    fireEvent(document, new Event("visibilitychange"))
    await screen.findByRole("button", { name: "Desconectar Claude" })
    leer = () => Promise.reject(new TypeError("Failed to fetch"))
    await act(async () => {
      fireEvent(document, new Event("visibilitychange"))
    })
    expect(lecturas()).toHaveLength(3)
    expect(screen.getByRole("button", { name: "Desconectar Claude" })).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull()
  })
})

describe("mis conexiones", () => {
  beforeEach(() => {
    leer = () => Promise.resolve(estadoIa({ conexiones: [MIA] }))
  })
  const abrir = async () => {
    const boton = await screen.findByRole("button", { name: "Desconectar Claude" })
    boton.focus()
    fireEvent.click(boton)
    return within(await screen.findByRole("dialog"))
  }

  it("dice desde cuándo y el último uso, con el día de la empresa", async () => {
    // Las 02:00 UTC del 28 son todavía el 27 en Ecuador y ya el 28 en Japón.
    montar()
    await screen.findByText(/27 dic/)
    expect(texto()).toContain("Todavía sin usar")
    usarRegional(PRUEBA_JAPON)
    await screen.findByText(/28 dic/)
  })

  it("pide confirmación, avisa qué pasa y cancelar no envía nada", async () => {
    montar()
    const dialogo = await abrir()
    expect(texto()).toContain("al instante")
    expect(texto()).toContain("no se borran")
    expect(document.activeElement).toBe(dialogo.getByRole("button", { name: "Cancelar" }))
    fireEvent.click(dialogo.getByRole("button", { name: "Cancelar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(borrados()).toEqual([])
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Desconectar Claude" }))
  })

  it("desconecta una sola vez, quita la fila y deja el foco en el título", async () => {
    let terminar = () => {}
    borrar = () => new Promise<void>((listo) => (terminar = listo))
    montar()
    const boton = (await abrir()).getByRole("button", { name: "Desconectar" })
    fireEvent.click(boton)
    fireEvent.click(boton)
    expect(borrados()).toEqual(["/conexion-ia/c1"])
    const cancelar = screen.getByRole("button", { name: "Cancelar" })
    expect(cancelar.getAttribute("aria-disabled")).toBe("true")
    expect(cancelar.className).toContain("aria-disabled:opacity-50")
    await act(async () => terminar())
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(screen.queryByRole("button", { name: "Desconectar Claude" })).toBeNull()
    expect(toast.success).toHaveBeenCalledWith("Claude desconectado.")
    expect(document.activeElement).toBe(await titulo())
  })

  it("si falla, el diálogo lo dice y la conexión sigue", async () => {
    borrar = () => Promise.reject(explicado(503, "No se pudo desconectar."))
    montar()
    const dialogo = await abrir()
    fireEvent.click(dialogo.getByRole("button", { name: "Desconectar" }))
    expect((await dialogo.findByRole("alert")).textContent).toBe("No se pudo desconectar.")
    fireEvent.click(dialogo.getByRole("button", { name: "Cancelar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(screen.getByRole("button", { name: "Desconectar Claude" })).toBeTruthy()
  })

  it("si ya estaba desconectada (404), queda como desconectada", async () => {
    borrar = () => Promise.reject(explicado(404, "No existe."))
    montar()
    fireEvent.click((await abrir()).getByRole("button", { name: "Desconectar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(screen.queryByRole("button", { name: "Desconectar Claude" })).toBeNull()
  })
})
