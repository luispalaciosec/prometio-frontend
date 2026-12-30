import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { OportunidadPage } from "@/pages/OportunidadPage"
import { PipelinePage } from "@/pages/PipelinePage"
import { useAuthStore } from "@/store/auth-store"
import { elegirEtapa, ETAPAS, falta, OPORTUNIDAD, requisitos, servidor, VENDEDOR } from "@/test/mover"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const MENU = "Acciones de Venta de prueba"
const columna = (nombre: string) => screen.getByRole("heading", { name: nombre }).closest("section")!
const enColumna = (nombre: string) => within(columna(nombre)).queryByText("Venta de prueba") !== null

function tablero(patch: () => { status?: number; json: unknown }, req = requisitos([])) {
  let guardada = OPORTUNIDAD
  const s = servidor({
    "GET /oportunidades": () => ({ json: [guardada] }),
    "GET /config/etapas-pipeline": () => ({ json: ETAPAS }),
    "GET /oportunidades/o1/requisitos": req,
    "PATCH /oportunidades/o1": (cuerpo) => {
      const r = patch()
      if (!r.status) {
        guardada = { ...OPORTUNIDAD, etapa: String(cuerpo?.etapa) }
        return { json: guardada }
      }
      return r
    },
  })
  render(
    <MemoryRouter>
      <PipelinePage />
    </MemoryRouter>,
  )
  return s
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem("prometio-pipeline-vista", "tablero")
  useAuthStore.setState({ perfil: VENDEDOR })
})
afterEach(() => vi.unstubAllGlobals())

describe("«Mover a…» en cada tarjeta", () => {
  it("lista las etapas, marca la actual, mueve por teclado, lo anuncia y conserva el foco", async () => {
    const s = tablero(() => ({ json: null }))
    await screen.findByText("Venta de prueba")

    fireEvent.keyDown(screen.getByRole("button", { name: MENU }), { key: "Enter" })
    const opciones = await screen.findAllByRole("menuitemradio")
    expect(opciones.map((o) => o.textContent)).toEqual(["Inicio", "Demo", "Cliente", "Descartada"])
    expect(opciones[0].getAttribute("aria-checked")).toBe("true")
    await act(async () => void fireEvent.keyDown(opciones[1], { key: "Enter" }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("«Venta de prueba» ahora está en Demo."))
    await waitFor(() => expect(s.de("GET", "/oportunidades")).toHaveLength(2))
    await act(async () => {})
    expect(enColumna("Demo")).toBe(true)
    expect(document.activeElement).toBe(screen.getByRole("button", { name: MENU }))
  })

  it("la tarjeta pasa a la columna nueva sin esperar y vuelve si otra persona la movió", async () => {
    let responder!: () => void
    const espera = new Promise<void>((r) => (responder = r))
    tablero(() => ({ status: 409, json: { detail: "Otra persona la movió." } }))
    await screen.findByText("Venta de prueba")
    const real = globalThis.fetch
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (init?.method === "PATCH") await espera
      return real(url, init)
    })

    await elegirEtapa("Demo", MENU)
    expect(enColumna("Demo")).toBe(true)
    // Mientras tanto no se arrastra ni se mueve otra vez.
    const tarjeta = screen.getByText("Venta de prueba").closest("article")!
    expect(tarjeta.getAttribute("aria-busy")).toBe("true")
    expect(tarjeta.querySelector("[aria-roledescription]")?.getAttribute("aria-disabled")).toBe("true")
    expect(screen.getByRole("button", { name: MENU }).getAttribute("aria-disabled")).toBe("true")

    await act(async () => responder())
    await waitFor(() => expect(enColumna("Inicio")).toBe(true))
    expect(toast.error).toHaveBeenCalledWith("Otra persona la movió.")
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: MENU })))
  })

  it.each([
    ["vuelve a su columna", { status: 409, json: { detail: "Otra persona la movió." } }, "Inicio"],
    ["se queda en la nueva", { json: null }, "Demo"],
  ])("devuelve el foco aunque la pantalla se pinte después de terminar todo: %s", async (_, respuesta, final) => {
    let responder!: () => void
    const espera = new Promise<void>((r) => (responder = r))
    tablero(() => respuesta)
    await screen.findByText("Venta de prueba")
    const real = globalThis.fetch
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (init?.method === "PATCH") await espera
      return real(url, init)
    })
    await elegirEtapa("Demo", MENU)

    // `act` no pinta hasta que termina: es un navegador lento.
    await act(async () => {
      responder()
      await new Promise((r) => setTimeout(r, 50))
    })
    expect(enColumna(final)).toBe(true)
    expect(document.activeElement).toBe(screen.getByRole("button", { name: MENU }))
  })

  it("si falta algo, la tarjeta no se queda en la columna nueva", async () => {
    tablero(() => ({ json: null }), requisitos([falta("valor", "Valor estimado")]))
    await screen.findByText("Venta de prueba")
    await elegirEtapa("Demo", MENU)
    await screen.findByRole("dialog")
    const titulos = screen.getAllByRole("heading", { level: 2, hidden: true })
    const inicio = titulos.find((h) => h.textContent === "Inicio")!.closest("section")!
    expect(inicio.textContent).toContain("Venta de prueba")
  })
})

describe("«Mover a…» en la ficha", () => {
  it.each([
    ["con campos propios", 200],
    ["con el servidor anterior", 404],
  ])("mueve y muestra la etapa nueva (%s)", async (_, status) => {
    let guardada = OPORTUNIDAD
    const s = servidor({
      "GET /oportunidades/o1": () => ({ json: guardada }),
      "GET /config/etapas-pipeline": () => ({ json: ETAPAS }),
      "GET /oportunidades/o1/requisitos": () => ({ status, json: { nivel: "no", puede_exceptuar: false, faltantes: [] } }),
      "GET /config/campos-oportunidad": () => ({
        status,
        json: [{ id: "f1", clave: "dolor", etiqueta: "Qué le duele", tipo: "texto", opciones: [], orden: 1, activo: true }],
      }),
      "PATCH /oportunidades/o1": (cuerpo) => {
        guardada = { ...OPORTUNIDAD, etapa: String(cuerpo?.etapa) }
        return { json: guardada }
      },
    })
    render(
      <MemoryRouter initialEntries={["/pipeline/o1"]}>
        <Routes>
          <Route path="/pipeline/:id" element={<OportunidadPage />} />
        </Routes>
      </MemoryRouter>,
    )
    await screen.findByRole("button", { name: "Mover a…" })
    expect(screen.queryByText("Qué le duele") !== null).toBe(status === 200)
    const etapa = () => screen.getByText("Etapa").nextElementSibling?.textContent
    expect(etapa()).toBe("Inicio")

    await elegirEtapa("Demo", "Mover a…")
    await waitFor(() => expect(etapa()).toBe("Demo"))
    expect(toast.success).toHaveBeenCalledWith("«Venta de prueba» ahora está en Demo.")
    await waitFor(() => expect(s.de("GET", "/oportunidades/o1")).toHaveLength(2))
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Mover a…" }))
  })
})
