import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter, useLocation } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AppRoutes } from "@/App"
import { ApiError } from "@/lib/api-client"
import { useAuthStore } from "@/store/auth-store"

const apiFetch = vi.hoisted(() => vi.fn())
const abrirPrograma = vi.hoisted(() => vi.fn())
const auth = vi.hoisted(() => ({ signInWithPassword: vi.fn(), signInWithOAuth: vi.fn(), signOut: vi.fn() }))

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiFetch,
}))
vi.mock("@/lib/regreso-programa", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/regreso-programa")>()),
  abrirPrograma,
}))
vi.mock("@/lib/supabase", () => ({ isSupabaseConfigured: true, supabase: { auth } }))
vi.mock("@/lib/formulario-web-urls", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/formulario-web-urls")>()),
  getMarcaPublica: () => Promise.resolve({}),
}))
vi.mock("@/components/mode-toggle", () => ({ ModeToggle: () => null }))
vi.mock("@/components/app-shell", () => ({ AppShell: () => <p>armazón de la app</p> }))

const RUTA = "/permitir-asistente?solicitud=sol-1"
const API = "/conexion-ia/solicitudes/sol-1"
const CUENTA = "/cuenta#asistente-ia"
const REGRESO = "https://claude.ai/api/mcp/auth_callback?code=c1&state=s1"

function sesion(id: string) {
  return {
    session: { user: { id, email: `${id}@example.com` } } as never,
    user: { id, email: `${id}@example.com` } as never,
    perfil: null,
    loading: false,
  }
}

let leer: () => Promise<unknown>
let decidir: () => Promise<unknown>

function noExplicado(status: number, detail: string) {
  return new ApiError(status, detail)
}
function explicado(status: number, detail: string) {
  const error = new ApiError(status, detail)
  error.explicado = true
  return error
}

const envios = () => apiFetch.mock.calls.filter(([, init]) => init?.method === "POST")
const lecturas = () => apiFetch.mock.calls.filter(([ruta, init]) => ruta === API && !init?.method)

function Aqui() {
  const location = useLocation()
  return <p data-testid="ruta">{location.pathname + location.search}</p>
}
const ruta = () => screen.getByTestId("ruta").textContent

function abrir(entrada = RUTA) {
  return render(
    <MemoryRouter initialEntries={[entrada]}>
      <AppRoutes />
      <Aqui />
    </MemoryRouter>,
  )
}

const boton = (name: string) => screen.findByRole("button", { name })
const titulo = () => screen.getByRole("heading", { level: 1 })

beforeEach(() => {
  leer = () => Promise.resolve({ programa: "claude", persona: "Ana Pérez", vence_en: "2026-12-31T12:00:00Z", iniciada: true })
  decidir = () => Promise.resolve({ ir_a: REGRESO })
  apiFetch.mockReset()
  apiFetch.mockImplementation((path: string, init?: RequestInit) => {
    if (path !== API) return Promise.resolve([])
    return init?.method === "POST" ? decidir() : leer()
  })
  abrirPrograma.mockReset()
  window.sessionStorage.clear()
  useAuthStore.setState(sesion("ana"))
  auth.signOut.mockReset()
  auth.signOut.mockResolvedValue({ error: null })
  auth.signInWithPassword.mockReset()
  auth.signInWithPassword.mockImplementation(async () => {
    act(() => useAuthStore.setState(sesion("beto")))
    return { error: null }
  })
})

async function entrar() {
  fireEvent.change(await screen.findByLabelText("Correo"), { target: { value: "b@example.com" } })
  fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "clave-de-prueba" } })
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }))
}

describe("lo que se muestra", () => {
  it.each([
    ["claude", "Claude", "Claude, de Anthropic"],
    ["chatgpt", "ChatGPT", "ChatGPT, de OpenAI"],
  ])("dice quién pide, qué podrá ver y a quién se envía (%s)", async (programa, nombre, empresa) => {
    leer = () => Promise.resolve({ programa, persona: "Ana Pérez", vence_en: "", iniciada: true })
    abrir()
    expect(await screen.findByRole("heading", { level: 1, name: `${nombre} quiere consultar tu prometIO` })).toBeTruthy()
    const texto = document.body.textContent ?? ""
    expect(texto).toContain(
      "Podrá consultar lo mismo que tú ves en prometIO: ventas, metas, actividades, contactos, empresas, cotizaciones y alertas.",
    )
    expect(texto).toContain("No podrá crear, cambiar ni borrar nada.")
    expect(texto).toContain(`Lo que consultes se enviará a ${empresa}.`)
    expect(texto).toContain(
      "No se envían costos ni márgenes, ni los campos de correo y teléfono. Las notas del equipo sí se envían y pueden contener esos datos.",
    )
    expect(texto).toContain(
      `Permite esto solo si tú acabas de pedirlo en ${nombre}. Si llegaste por un enlace que te envió otra persona, pulsa «Cancelar».`,
    )
    expect(texto).toContain("Entraste como Ana Pérez (ana@example.com)")
    // Fuera del armazón.
    expect(screen.queryByText("armazón de la app")).toBeNull()
  })

  it("empieza con el foco en el título y no envía ni abre nada sin pulsar", async () => {
    abrir()
    await boton("Permitir")
    expect(document.activeElement).toBe(titulo())
    expect(envios()).toHaveLength(0)
    expect(abrirPrograma).not.toHaveBeenCalled()
  })
})

describe("decidir", () => {
  it.each([
    ["Permitir", true],
    ["Cancelar", false],
  ])("«%s» envía la decisión y vuelve al programa", async (nombre, permitir) => {
    abrir()
    fireEvent.click(await boton(nombre))
    await waitFor(() => expect(abrirPrograma).toHaveBeenCalledWith(REGRESO))
    expect(envios()).toHaveLength(1)
    expect(JSON.parse(envios()[0][1].body)).toEqual({ permitir })
  })

  it("con doble clic, o pulsando los dos, hay un solo envío", async () => {
    abrir()
    const permitir = await boton("Permitir")
    const cancelar = await boton("Cancelar")
    fireEvent.click(permitir)
    fireEvent.click(permitir)
    fireEvent.click(cancelar)
    await waitFor(() => expect(abrirPrograma).toHaveBeenCalledTimes(1))
    // Tampoco mientras el navegador sale hacia el programa.
    fireEvent.click(permitir)
    fireEvent.click(cancelar)
    await act(async () => {})
    expect(envios()).toHaveLength(1)
  })

  it.each(["https://claude.ai.otro.com/x", "http://claude.ai/x", "https://ana@claude.ai/x", undefined])(
    "no abre una dirección de regreso ajena (%s) y lo dice",
    async (ir_a) => {
      decidir = () => Promise.resolve({ ir_a })
      abrir()
      fireEvent.click(await boton("Permitir"))
      await screen.findByRole("heading", { level: 1, name: "No se completó la conexión" })
      expect(document.body.textContent).toContain("no es de Claude ni de ChatGPT")
      expect(document.body.textContent).toContain("Empieza de nuevo en tu cuenta: en «Tu asistente de IA», pulsa el botón para conectar Claude.")
      expect(abrirPrograma).not.toHaveBeenCalled()
      expect(screen.queryByRole("button", { name: "Permitir" })).toBeNull()
    },
  )

  it("si se cae la red, lo dice, conserva el foco y se puede repetir", async () => {
    decidir = () => Promise.reject(new TypeError("Failed to fetch"))
    abrir()
    const permitir = await boton("Permitir")
    permitir.focus()
    fireEvent.click(permitir)
    const alerta = await screen.findByRole("alert")
    expect(alerta.textContent).toContain("No pudimos confirmar tu respuesta.")
    expect(alerta.textContent).toContain("Revisa tu conexión")
    expect(alerta.textContent).not.toContain("Failed to fetch")
    expect(document.activeElement).toBe(permitir)

    decidir = () => Promise.resolve({ ir_a: REGRESO })
    fireEvent.click(permitir)
    await waitFor(() => expect(abrirPrograma).toHaveBeenCalledWith(REGRESO))
    expect(envios()).toHaveLength(2)
  })

  it("con un fallo del servidor no afirma que no se envió, y se puede repetir", async () => {
    decidir = () => Promise.reject(noExplicado(502, "Bad Gateway"))
    abrir()
    fireEvent.click(await boton("Permitir"))
    expect((await screen.findByRole("alert")).textContent).toContain("No pudimos confirmar tu respuesta.")
    decidir = () => Promise.reject(explicado(409, "Esta solicitud ya se respondió."))
    fireEvent.click(await boton("Permitir"))
    await screen.findByText("Si Claude ya aparece conectado, no tienes que hacer nada. Si no, empieza de nuevo en tu cuenta.")
  })

  it("si el servidor no contesta a tiempo, se puede repetir", async () => {
    abrir()
    const permitir = await boton("Permitir")
    const plazo = new AbortController()
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(plazo.signal)
    decidir = () => new Promise((_, falla) => plazo.signal.addEventListener("abort", () => falla(plazo.signal.reason)))
    fireEvent.click(permitir)
    expect(envios()[0][1].signal).toBe(plazo.signal)
    plazo.abort(new DOMException("signal timed out", "TimeoutError"))
    expect((await screen.findByRole("alert")).textContent).toContain("Revisa tu conexión")
    expect(permitir.getAttribute("aria-disabled")).toBeNull()
  })

  it("si el navegador no sale, a los 5 segundos ofrece el enlace de regreso", async () => {
    abrir()
    const permitir = await boton("Permitir")
    vi.useFakeTimers()
    try {
      fireEvent.click(permitir)
      await act(() => vi.advanceTimersByTimeAsync(4_900))
      expect(abrirPrograma).toHaveBeenCalledTimes(1)
      expect(screen.queryByRole("link", { name: "Volver a Claude" })).toBeNull()
      await act(() => vi.advanceTimersByTimeAsync(200))
      expect(document.body.textContent).toContain("¿No volviste a Claude? Si ya aparece conectado, no tienes que hacer nada. Volver a Claude")
      expect(screen.getByRole("link", { name: "Volver a Claude" }).getAttribute("href")).toBe(REGRESO)
      fireEvent.click(permitir)
      expect(envios()).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it("si vence antes de pulsar, muestra el motivo y ya no deja decidir", async () => {
    decidir = () => Promise.reject(explicado(410, "La solicitud venció."))
    abrir()
    fireEvent.click(await boton("Permitir"))
    await screen.findByText("La solicitud venció.")
    expect(document.body.textContent).toContain("Empieza de nuevo en tu cuenta: en «Tu asistente de IA», pulsa el botón para conectar Claude.")
    expect(screen.queryByRole("button", { name: "Permitir" })).toBeNull()
    expect(document.activeElement).toBe(titulo())
  })
})

describe("una conexión que no empezó en Cuenta", () => {
  const TITULO = "Primero empieza desde tu cuenta"
  const sinIniciar = (extra: object) => () =>
    Promise.resolve({ programa: "claude", persona: "Ana Pérez", vence_en: "", ...extra })

  it.each([
    ["el servidor lo dice", { iniciada: false }],
    ["un servidor anterior no lo dice", {}],
  ])("si %s, no se puede permitir", async (_caso, extra) => {
    leer = sinIniciar(extra)
    abrir()
    await screen.findByRole("heading", { level: 1, name: TITULO })
    expect(document.activeElement).toBe(titulo())
    expect(screen.queryByRole("button", { name: "Permitir" })).toBeNull()
    const texto = document.body.textContent ?? ""
    expect(texto).toContain(
      "Esta solicitud de Claude no sirve: no la empezaste desde tu cuenta o se acabó el tiempo. Ve a tu cuenta, pulsa el botón para conectar Claude y luego conecta otra vez desde Claude. Si ya pulsaste el botón, solo te falta ese último paso.",
    )
    expect(texto).toContain("Si llegaste por un enlace que te envió alguien, no sigas y avisa a quien administra prometIO.")
    expect(screen.getByRole("link", { name: "Ir a mi cuenta" }).getAttribute("href")).toBe(CUENTA)
    expect(envios()).toHaveLength(0)
  })

  it.each([
    ["sin inicio", false, "Cancelar"],
    ["con inicio", true, "Permitir"],
  ])("esta pantalla nunca la empieza por la persona (%s)", async (_caso, iniciada, decision) => {
    const iniciar = () => apiFetch.mock.calls.filter(([r]) => String(r).startsWith("/conexion-ia/iniciar"))
    leer = sinIniciar({ iniciada })
    const { unmount } = abrir(`${RUTA}&programa=claude&iniciar=1`)
    fireEvent.click(await boton(decision))
    await waitFor(() => expect(abrirPrograma).toHaveBeenCalledWith(REGRESO))
    expect(iniciar()).toEqual([])
    unmount()
    if (iniciada) return
    abrir()
    fireEvent.click(await screen.findByRole("link", { name: "Ir a mi cuenta" }))
    await waitFor(() => expect(ruta()).toBe("/cuenta"))
    expect(iniciar()).toEqual([])
  })

  it("«Cancelar» rechaza la solicitud y vuelve al programa", async () => {
    leer = sinIniciar({ iniciada: false })
    abrir()
    fireEvent.click(await boton("Cancelar"))
    await waitFor(() => expect(abrirPrograma).toHaveBeenCalledWith(REGRESO))
    expect(envios().map(([, init]) => JSON.parse(init.body))).toEqual([{ permitir: false }])
  })

  it("si el servidor la rechaza al permitir, lleva a lo mismo", async () => {
    decidir = () => Promise.reject(explicado(403, "Esta conexión no la empezaste desde tu cuenta."))
    abrir()
    fireEvent.click(await boton("Permitir"))
    await screen.findByRole("heading", { level: 1, name: TITULO })
    expect(document.activeElement).toBe(titulo())
    expect(screen.queryByRole("button", { name: "Permitir" })).toBeNull()
    expect(await boton("Cancelar")).toBeTruthy()
  })

  it("otro 403 al permitir sigue diciendo su motivo", async () => {
    decidir = () => Promise.reject(explicado(403, "La conexión está apagada."))
    abrir()
    fireEvent.click(await boton("Permitir"))
    await screen.findByText("La conexión está apagada.")
    expect(screen.queryByText(TITULO)).toBeNull()
  })
})

describe("cuando no se puede", () => {
  const VOLVER = "Empieza de nuevo en tu cuenta: en «Tu asistente de IA», pulsa el botón de Claude o de ChatGPT."
  const ADMIN = "Habla con quien administra prometIO en tu empresa."

  it.each([
    [403, "La conexión con Claude y ChatGPT está apagada.", ADMIN],
    [403, "Tu equipo no puede conectar un asistente.", ADMIN],
    [404, "Esta solicitud no existe o la abrió otra cuenta.", VOLVER],
    [
      409,
      "Ya respondiste esta solicitud.",
      "Si Claude o ChatGPT ya aparece conectado, no tienes que hacer nada. Si no, empieza de nuevo en tu cuenta.",
    ],
    [410, "La solicitud venció.", VOLVER],
  ])("%s: «%s» y qué hacer", async (status, detail, paso) => {
    leer = () => Promise.reject(explicado(status, detail))
    abrir()
    expect(await screen.findByText(detail)).toBeTruthy()
    expect(document.body.textContent).toContain(paso)
    expect(document.activeElement).toBe(titulo())
    expect(screen.queryByRole("button", { name: "Permitir" })).toBeNull()
    const enlaces = screen.getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])
    expect(enlaces).toEqual([status === 403 ? ["Ir a prometIO", "/"] : ["Ir a mi cuenta", CUENTA]])
    expect(envios()).toHaveLength(0)
  })

  it("con un servidor anterior no muestra «Not Found»", async () => {
    leer = () => Promise.reject(explicado(404, "Not Found"))
    abrir()
    await screen.findByText(ADMIN)
    expect(document.body.textContent).not.toContain("Not Found")
    // Ahí la sección del asistente no existe.
    expect(screen.getByRole("link", { name: "Ir a prometIO" }).getAttribute("href")).toBe("/")
  })

  it("con una solicitud mal escrita no muestra el texto técnico", async () => {
    leer = () => Promise.reject(noExplicado(422, "Input should be a valid UUID"))
    abrir()
    await screen.findByText(VOLVER)
    expect(document.body.textContent).not.toContain("UUID")
    expect(screen.getByRole("link", { name: "Ir a mi cuenta" }).getAttribute("href")).toBe(CUENTA)
  })

  it.each(["/permitir-asistente", "/permitir-asistente?solicitud=", "/permitir-asistente?solicitud=%20"])(
    "sin solicitud en la dirección (%s) no pregunta al servidor",
    async (entrada) => {
      abrir(entrada)
      await screen.findByText(VOLVER)
      expect(apiFetch.mock.calls.filter(([r]) => String(r).startsWith("/conexion-ia"))).toHaveLength(0)
    },
  )

  it.each([
    ["sin red", new TypeError("Failed to fetch")],
    ["con un fallo del servidor", noExplicado(500, "Internal Server Error")],
    ["sin respuesta a tiempo", new DOMException("signal timed out", "TimeoutError")],
  ])("%s al abrir se puede reintentar", async (_caso, error) => {
    leer = () => Promise.reject(error)
    abrir()
    const reintentar = await boton("Reintentar")
    expect(lecturas()[0][1].signal).toBeInstanceOf(AbortSignal)
    expect(document.body.textContent).not.toContain(error.message)
    leer = () => Promise.resolve({ programa: "chatgpt", persona: "Ana Pérez", vence_en: "", iniciada: true })
    fireEvent.click(reintentar)
    expect(await boton("Permitir")).toBeTruthy()
    expect(document.activeElement).toBe(titulo())
  })

  it("al reintentar, el foco no se pierde mientras espera ni si vuelve a fallar", async () => {
    leer = () => Promise.reject(new TypeError("Failed to fetch"))
    abrir()
    const reintentar = await boton("Reintentar")
    let fallar = () => {}
    leer = () => new Promise((_, falla) => (fallar = () => falla(new TypeError("Failed to fetch"))))
    reintentar.focus()
    fireEvent.click(reintentar)
    fireEvent.click(reintentar)
    expect(document.activeElement).toBe(reintentar)
    expect(reintentar.getAttribute("aria-disabled")).toBe("true")
    expect(lecturas()).toHaveLength(2)
    await act(async () => fallar())
    expect(document.activeElement).toBe(titulo())
    expect(reintentar.getAttribute("aria-disabled")).toBeNull()
  })

  it("anuncia la carga en una región que ya existía vacía", async () => {
    leer = () => new Promise(() => {})
    abrir()
    const region = screen.getByRole("status")
    expect(region.textContent).toBe("")
    await waitFor(() => expect(region.textContent).toBe("Abriendo la solicitud…"))
    expect(screen.getByRole("status")).toBe(region)
  })

  it("con la sesión vencida ofrece entrar de nuevo", async () => {
    leer = () => Promise.reject(explicado(401, "Token inválido."))
    abrir()
    fireEvent.click(await boton("Entrar de nuevo"))
    await waitFor(() => expect(ruta()).toBe("/login"))
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" })
  })
})

describe("la cuenta", () => {
  it("sin sesión pasa por el login y vuelve a la misma solicitud", async () => {
    useAuthStore.setState({ session: null, user: null, perfil: null, loading: false })
    abrir()
    await waitFor(() => expect(ruta()).toBe("/login"))
    expect(lecturas()).toHaveLength(0)
    await entrar()
    expect(await boton("Permitir")).toBeTruthy()
    expect(ruta()).toBe(RUTA)
  })

  it("«Cambiar de cuenta» cierra la sesión y vuelve a la misma solicitud, que ya es de la primera persona", async () => {
    abrir()
    fireEvent.click(await boton("Cambiar de cuenta"))
    await waitFor(() => expect(ruta()).toBe("/login"))
    expect(auth.signOut).toHaveBeenCalledTimes(1)
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" })
    leer = () => Promise.reject(explicado(404, "No encontramos esta solicitud."))
    await entrar()
    await screen.findByText("No encontramos esta solicitud.")
    expect(ruta()).toBe(RUTA)
    expect(document.body.textContent).toContain("Empieza de nuevo en tu cuenta: en «Tu asistente de IA», pulsa el botón de Claude o de ChatGPT.")
    // Sin respuesta del servidor, la cuenta sale de la sesión.
    expect(document.body.textContent).toContain("Entraste como beto@example.com")
    expect(envios()).toHaveLength(0)
  })

  it("mientras se cierra la sesión no se puede decidir ni cerrar otra vez", async () => {
    let terminar = () => {}
    auth.signOut.mockReturnValue(new Promise((listo) => (terminar = () => listo({ error: null }))))
    abrir()
    const cambiar = await boton("Cambiar de cuenta")
    fireEvent.click(cambiar)
    for (const nombre of ["Cambiar de cuenta", "Permitir", "Cancelar"]) {
      const b = screen.getByRole("button", { name: nombre })
      expect(b.getAttribute("aria-disabled")).toBe("true")
      fireEvent.click(b)
    }
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Cerrando tu sesión…"))
    expect(auth.signOut).toHaveBeenCalledTimes(1)
    expect(envios()).toHaveLength(0)
    await act(async () => terminar())
    await waitFor(() => expect(ruta()).toBe("/login"))
  })

  it("no mezcla el nombre de una cuenta con el correo de otra", async () => {
    leer = () => Promise.reject(explicado(410, "La solicitud venció."))
    useAuthStore.setState({ ...sesion("beto"), perfil: { id: "ana", nombre_completo: "Ana Pérez" } as never })
    abrir()
    await screen.findByText("La solicitud venció.")
    expect(document.body.textContent).toContain("Entraste como beto@example.com")
    expect(document.body.textContent).not.toContain("Ana Pérez")
  })

  it("si la cuenta cambia en otra pestaña, vuelve a leer: nunca decide con un nombre que ya no es", async () => {
    abrir()
    await boton("Permitir")
    leer = () => Promise.reject(explicado(404, "No encontramos esta solicitud."))
    act(() => useAuthStore.setState(sesion("beto")))
    await screen.findByText("No encontramos esta solicitud.")
    expect(document.body.textContent).not.toContain("Ana Pérez")
    expect(screen.queryByRole("button", { name: "Permitir" })).toBeNull()
  })
})
