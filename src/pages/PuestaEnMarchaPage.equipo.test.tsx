import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { BrowserRouter } from "react-router-dom"
import { toast } from "sonner"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { AppRoutes } from "@/App"
import { ThemeProvider } from "@/components/theme-provider"
import { ApiError } from "@/lib/api-client"
import { reiniciarPuestaEnMarcha } from "@/lib/puesta-en-marcha-store"
import { useAuthStore } from "@/store/auth-store"
import { estadoPuesta } from "@/test/puesta-en-marcha"
import { sinRegional } from "@/test/regional"
import type { Perfil } from "@/types/perfil"
import type { EstadoPuestaEnMarcha, RespuestasUso } from "@/types/puesta-en-marcha"

const apiFetch = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiFetch,
}))

type Fila = Record<string, unknown>

let puesta: EstadoPuestaEnMarcha
let perfiles: Fila[]
/** Lo que falla al invitar, en orden. */
let fallos: Error[]
/** La invitación queda hecha aunque se pierda la respuesta. */
let respuestaPerdida: boolean
/** Relecturas de la lista que fallan, después de la primera. */
let fallaRelectura: boolean
/** Lo que se espera antes de responder a la invitación. */
let espera: Promise<void>

/** Lo que tarda cada respuesta: ninguna prueba debe contar con que sea instantánea. */
const DEMORA_MS = 3

const ANTES = { uso: "listo", empresa: "listo", marca: "listo", modulos: "listo", servicios: "listo", precios: "listo" } as const
const respuestas = (equipo: RespuestasUso["equipo"]): RespuestasUso => ({
  equipo, cobro: ["proyecto"], proveedores: false, clientes: ["empresas"], origen: ["web"],
})
const ANA = { id: "p1", nombre_completo: "Ana", equipo: "administrativo", rol_ventas: null, activo: true }
const LUZ = { id: "p2", nombre_completo: "Luz Mora", equipo: "ventas", rol_ventas: "vendedor", activo: true }

const enviados = (metodo: string, ruta: string) =>
  apiFetch.mock.calls
    .filter(([path, init]) => path === ruta && (init as RequestInit | undefined)?.method === metodo)
    .map(([, init]) => JSON.parse(String((init as RequestInit).body ?? "null")) as Fila)
const invitaciones = () => enviados("POST", "/perfiles/invitar")
const confirmaciones = () => enviados("PATCH", "/puesta-en-marcha/equipo")
const url = () => window.location.pathname + window.location.search
/** Como un clic de verdad: el botón se queda con el foco. */
const pulsar = (name: string | RegExp) => {
  const boton = screen.getByRole("button", { name })
  boton.focus()
  fireEvent.click(boton)
}
const campo = (name: string) => screen.getByLabelText<HTMLInputElement>(name)
const escribir = (name: string, value: string) => fireEvent.change(campo(name), { target: { value } })
const soloYo = () => screen.getByRole("checkbox", { name: "Por ahora solo yo" })
const recibe = () => screen.getByRole("checkbox", { name: "Recibe clientes nuevos" })
const marcada = (el: HTMLElement) => el.getAttribute("aria-checked") === "true"
const equipo = () => within(screen.getByRole("region", { name: "Quién usa prometIO" }))

async function montar() {
  window.history.replaceState(null, "", "/puesta-en-marcha?paso=equipo")
  useAuthStore.setState({
    session: { user: { id: "p1" } } as never,
    user: { id: "p1" } as never,
    perfil: { ...ANA, organizacion_id: "org-1", email: "a@x.com" } as Perfil,
    loading: false,
  })
  render(
    <ThemeProvider defaultTheme="light" storageKey="test-theme">
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </ThemeProvider>,
  )
  await screen.findByRole("heading", { level: 2, name: "Tu equipo" })
}

function llenar() {
  escribir("Nombre", "Luz Mora")
  escribir("Correo", " Luz@X.com ")
}

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => {}
  Element.prototype.scrollIntoView ??= () => {}
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.matchMedia ??= ((media: string) => ({
    matches: false, media, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
})

beforeEach(() => {
  apiFetch.mockReset()
  sinRegional()
  reiniciarPuestaEnMarcha()
  puesta = estadoPuesta(ANTES, { respuestas: respuestas("equipo") })
  perfiles = [ANA]
  fallos = []
  respuestaPerdida = false
  fallaRelectura = false
  espera = Promise.resolve()
  let lecturas = 0
  apiFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    await new Promise((resolve) => setTimeout(resolve, DEMORA_MS))
    const cuerpo = (init?.body ? JSON.parse(String(init.body)) : {}) as Fila
    if (path === "/config/general") return { pais: "EC", moneda: "USD", nombre_impuesto: "IVA" }
    if (path === "/perfiles") {
      lecturas += 1
      if (fallaRelectura && lecturas > 1) throw new TypeError("Failed to fetch")
      return [...perfiles]
    }
    if (path === "/perfiles/invitar") {
      await espera
      const fallo = fallos.shift()
      if (fallo && !respuestaPerdida) throw fallo
      const nuevo = { id: `p${perfiles.length + 1}`, activo: true, ...cuerpo }
      perfiles.push(nuevo)
      if (fallo) throw fallo
      return nuevo
    }
    if (path === "/puesta-en-marcha") return puesta
    if (path === "/puesta-en-marcha/equipo") {
      const solo = (cuerpo.solo_yo as boolean | undefined) ?? puesta.solo_yo
      const listo = solo || perfiles.some((p) => p.equipo === "ventas" && p.activo)
      puesta = estadoPuesta({ ...ANTES, equipo: listo ? "listo" : "pendiente" }, { respuestas: puesta.respuestas, solo_yo: solo })
      if (!listo) {
        const paso = puesta.pasos.find((p) => p.clave === "equipo")
        if (paso) paso.motivo = "Invita a alguien de ventas o elige «Por ahora solo yo»."
      }
      return puesta
    }
    return []
  })
})

const SIN_CONFIRMAR =
  "No se pudo confirmar la invitación. Antes de repetirla, mira si la persona ya aparece en la lista y revisa que su equipo y su rol sean los correctos."
const MIRA_ANTES =
  "No pudimos confirmar esta invitación. Mira si la persona ya aparece en la lista: si está, borra lo que escribiste; si no, puedes enviarla otra vez."
const REPETIDO =
  "Ya hay alguien con ese correo en tu equipo. Si no aparece en la lista, puede estar desactivado: revísalo en Usuarios."

afterEach(() => vi.restoreAllMocks())

describe("Tu equipo", () => {
  it("quien contestó «solo» ve primero «Por ahora solo yo», ya marcada, y continuar manda solo_yo: true", async () => {
    puesta = estadoPuesta(ANTES, { respuestas: respuestas("solo") })
    await montar()
    expect(marcada(soloYo())).toBe(true)
    expect(soloYo().compareDocumentPosition(campo("Nombre")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    pulsar("Continuar")
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=leads"))
    expect(confirmaciones()).toEqual([{ estado: "confirmado", solo_yo: true }])
    expect(invitaciones()).toEqual([])
  })

  it("invitar manda recibe_leads: true, muestra a la persona y deja listo el paso", async () => {
    await montar()
    expect(marcada(soloYo())).toBe(false)
    expect(campo("Nombre").compareDocumentPosition(soloYo()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    llenar()
    expect(marcada(recibe())).toBe(true)
    pulsar("Enviar invitación")
    expect(await equipo().findByText("Luz Mora")).toBeTruthy()
    expect(invitaciones()).toEqual([
      { email: "luz@x.com", nombre_completo: "Luz Mora", equipo: "ventas", rol_ventas: "vendedor", recibe_leads: true },
    ])
    await waitFor(() => expect(campo("Nombre").value).toBe(""))
    expect(campo("Correo").value).toBe("")
    expect(screen.getByText("Le enviamos la invitación a luz@x.com.")).toBeTruthy()
    pulsar("Continuar")
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=leads"))
    expect(confirmaciones()).toEqual([{ estado: "confirmado" }])
  })

  it("cada rol en palabras manda su equipo y su rol; quien administra no recibe clientes salvo que se marque", async () => {
    await montar()
    llenar()
    fireEvent.click(screen.getByRole("radio", { name: "Vende y aprueba descuentos" }))
    expect(marcada(recibe())).toBe(true)
    pulsar("Enviar invitación")
    await waitFor(() => expect(campo("Nombre").value).toBe(""))
    llenar()
    fireEvent.click(screen.getByRole("radio", { name: "Administra" }))
    expect(marcada(recibe())).toBe(false)
    pulsar("Enviar invitación")
    await waitFor(() => expect(invitaciones()).toHaveLength(2))
    expect(invitaciones().map((i) => [i.equipo, i.rol_ventas, i.recibe_leads])).toEqual([
      ["ventas", "supervisor", true],
      ["administrativo", null, false],
    ])
    // Si termina antes de la respuesta, esta se lleva el fallo que prepara la prueba siguiente.
    await waitFor(() => expect(campo("Nombre").value).toBe(""))
  })

  it("un correo repetido muestra el motivo en su campo y no borra lo escrito", async () => {
    fallos = [new ApiError(409, "Ya existe un perfil con ese email")]
    await montar()
    llenar()
    pulsar("Enviar invitación")
    expect(await screen.findByText(REPETIDO)).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(campo("Correo")))
    expect(campo("Correo").getAttribute("aria-invalid")).toBe("true")
    expect([campo("Nombre").value, campo("Correo").value.trim()]).toEqual(["Luz Mora", "Luz@X.com"])
    // Nadie con ese nombre en la lista: sigue pendiente.
    pulsar("Continuar")
    expect(await screen.findByText(/Tienes una invitación sin enviar/)).toBeTruthy()
  })

  it("si el correo repetido es de alguien que ya se ve en la lista, deja continuar", async () => {
    perfiles = [ANA, LUZ]
    fallos = [new ApiError(409, "Ya existe un perfil con ese email")]
    await montar()
    llenar()
    pulsar("Enviar invitación")
    expect(await screen.findByText(REPETIDO)).toBeTruthy()
    await screen.findByRole("button", { name: "Enviar invitación" })
    pulsar("Continuar")
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=leads"))
  })

  it.each([
    ["se corta la conexión", new TypeError("Failed to fetch")],
    ["responde 502 sin texto", new ApiError(502, "")],
    ["responde 504 con texto del intermediario", new ApiError(504, "Gateway Timeout")],
  ])("si %s no reintenta sola: conserva lo escrito y avisa que pudo salir", async (_, fallo) => {
    fallos = [fallo]
    await montar()
    llenar()
    pulsar("Enviar invitación")
    expect((await screen.findByRole("alert")).textContent).toBe(SIN_CONFIRMAR)
    await screen.findByRole("button", { name: "Enviar invitación" })
    expect(campo("Nombre").value).toBe("Luz Mora")
    expect(invitaciones()).toHaveLength(1)
    // Continuar tampoco propone enviarla otra vez sin mirar.
    pulsar("Continuar")
    await waitFor(() => expect(screen.getAllByRole("alert").at(-1)?.textContent).toBe(MIRA_ANTES))
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Continuar" }))
    // Al cambiar lo escrito ya es otra invitación.
    escribir("Correo", "otra@x.com")
    pulsar("Continuar")
    expect(await screen.findByText(/Tienes una invitación sin enviar/)).toBeTruthy()
    expect(confirmaciones()).toEqual([])
  })

  it("si se perdió la respuesta pero la persona ya aparece, no pide repetirla y deja continuar", async () => {
    fallos = [new ApiError(502, "Sin confirmar.")]
    respuestaPerdida = true
    await montar()
    llenar()
    pulsar("Enviar invitación")
    expect(await equipo().findByText("Luz Mora")).toBeTruthy()
    expect(await screen.findByText("Luz Mora ya aparece en tu equipo. Revisa en Usuarios su rol y si recibe clientes nuevos.")).toBeTruthy()
    expect(screen.queryByRole("alert")).toBeNull()
    expect(campo("Nombre").value).toBe("")
    pulsar("Continuar")
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=leads"))
    expect(invitaciones()).toHaveLength(1)
  })

  it("si tampoco se puede volver a leer la lista, lo dice", async () => {
    fallos = [new TypeError("Failed to fetch")]
    fallaRelectura = true
    await montar()
    llenar()
    pulsar("Enviar invitación")
    expect((await screen.findByRole("alert")).textContent).toContain("tampoco pudimos leer la lista")
    expect(campo("Nombre").value).toBe("Luz Mora")
  })

  const enter = (extra: object = {}) => fireEvent.keyDown(campo("Correo"), { key: "Enter", ...extra })

  it("Enter en el correo envía la invitación una sola vez y no el paso", async () => {
    await montar()
    llenar()
    campo("Correo").focus()
    expect(enter()).toBe(false)
    enter()
    enter({ repeat: true })
    expect(await equipo().findByText("Luz Mora")).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(campo("Nombre")))
    expect(invitaciones()).toHaveLength(1)
    expect(confirmaciones()).toEqual([])
  })

  it("Enter en el correo valida igual que el botón", async () => {
    await montar()
    escribir("Correo", "luz@")
    campo("Correo").focus()
    enter()
    expect(screen.getByText("Escribe el nombre.")).toBeTruthy()
    expect(screen.getByText("Escribe un correo válido.")).toBeTruthy()
    expect(document.activeElement).toBe(campo("Nombre"))
    expect(invitaciones()).toEqual([])
  })

  it("si Enter falla, el foco vuelve al correo; mientras se compone un texto no envía", async () => {
    fallos = [new ApiError(422, "Ese correo no se puede usar.")]
    await montar()
    llenar()
    campo("Correo").focus()
    enter({ isComposing: true })
    expect(invitaciones()).toEqual([])
    enter()
    expect((await screen.findByRole("alert")).textContent).toBe("Ese correo no se puede usar.")
    await waitFor(() => expect(document.activeElement).toBe(campo("Correo")))
    expect(campo("Correo").value.trim()).toBe("Luz@X.com")
  })

  it("un doble clic manda una sola invitación", async () => {
    await montar()
    llenar()
    const enviar = screen.getByRole("button", { name: "Enviar invitación" })
    fireEvent.click(enviar)
    fireEvent.click(enviar)
    expect(await equipo().findByText("Luz Mora")).toBeTruthy()
    expect(invitaciones()).toHaveLength(1)
  })

  it("si la persona ya salió cuando termina bien, se avisa aparte", async () => {
    const aviso = vi.spyOn(toast, "success")
    let responder = () => {}
    espera = new Promise((resolve) => (responder = resolve))
    await montar()
    llenar()
    pulsar("Enviar invitación")
    await waitFor(() => expect(invitaciones()).toHaveLength(1))
    window.history.replaceState(window.history.state, "", "/")
    await act(async () => responder())
    await waitFor(() => expect(aviso).toHaveBeenCalledWith("Le enviamos la invitación a luz@x.com."))
  })

  it("pide el nombre y un correo válido antes de enviar", async () => {
    await montar()
    pulsar("Enviar invitación")
    expect(screen.getByText("Escribe el nombre.")).toBeTruthy()
    expect(document.activeElement).toBe(campo("Nombre"))
    escribir("Nombre", "Luz")
    escribir("Correo", "luz@")
    pulsar("Enviar invitación")
    expect(screen.getByText("Escribe un correo válido.")).toBeTruthy()
    expect(document.activeElement).toBe(campo("Correo"))
    expect(invitaciones()).toEqual([])
  })

  it("con una invitación a medio escribir no continúa ni la envía", async () => {
    puesta = estadoPuesta(ANTES, { respuestas: respuestas("solo") })
    await montar()
    escribir("Nombre", "Luz")
    pulsar("Continuar")
    expect(await screen.findByText(/Tienes una invitación sin enviar/)).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Enviar invitación" }))
    expect(confirmaciones()).toEqual([])
    expect(invitaciones()).toEqual([])
  })

  it("con alguien de ventas se puede quitar «Por ahora solo yo»: manda solo_yo: false", async () => {
    puesta = estadoPuesta({ ...ANTES, equipo: "listo" }, { respuestas: respuestas("solo"), solo_yo: true })
    perfiles = [ANA, LUZ]
    await montar()
    expect(marcada(soloYo())).toBe(true)
    fireEvent.click(soloYo())
    pulsar("Continuar")
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=leads"))
    expect(confirmaciones()).toEqual([{ estado: "confirmado", solo_yo: false }])
  })

  it("un paso ya listo muestra lo guardado, no la propuesta", async () => {
    puesta = estadoPuesta({ ...ANTES, equipo: "listo" }, { respuestas: respuestas("solo"), solo_yo: false })
    perfiles = [ANA, LUZ]
    await montar()
    expect(marcada(soloYo())).toBe(false)
  })

  it("sin nadie de ventas ni «solo yo», se queda y dice qué falta", async () => {
    await montar()
    pulsar("Continuar")
    expect((await screen.findByRole("alert")).textContent).toContain("Invita a alguien de ventas")
    expect(url()).toBe("/puesta-en-marcha?paso=equipo")
  })
})
