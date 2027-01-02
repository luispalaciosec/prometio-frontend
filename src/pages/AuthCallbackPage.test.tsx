import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { StrictMode } from "react"
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { guardarDestinoDeSesion } from "@/lib/destino"
import { AuthCallbackPage } from "@/pages/AuthCallbackPage"

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
}))
const conectarCalendar = vi.hoisted(() => vi.fn())

vi.mock("@/lib/supabase", () => ({ isSupabaseConfigured: true, supabase: { auth } }))
vi.mock("@/lib/api/google-calendar", () => ({ conectarCalendar }))

const SESION = { user: { id: "u1" }, provider_refresh_token: "r-de-prueba" }
const PERMITIR = "/permitir-asistente?solicitud=abc-123"
const GUARDADO = "prometio-destino"

function Aqui() {
  const location = useLocation()
  return (
    <p data-testid="ruta">
      {location.pathname + location.search}
      {location.state ? ` ${JSON.stringify(location.state)}` : ""}
    </p>
  )
}

function renderCallback(query = "") {
  window.history.pushState(null, "", `/auth/callback${query}`)
  return render(
    <StrictMode>
      <BrowserRouter>
        <Routes>
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="*" element={<Aqui />} />
        </Routes>
      </BrowserRouter>
    </StrictMode>,
  )
}

async function ruta() {
  return (await screen.findByTestId("ruta")).textContent
}

beforeEach(() => {
  window.sessionStorage.clear()
  conectarCalendar.mockReset()
  conectarCalendar.mockResolvedValue(undefined)
  auth.getSession.mockReset()
  auth.getSession.mockResolvedValue({ data: { session: SESION } })
  auth.onAuthStateChange.mockReset()
  auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } })
})

describe("AuthCallbackPage: a dónde vuelve", () => {
  it("vuelve al destino guardado con su solicitud y lo borra", async () => {
    window.sessionStorage.setItem(GUARDADO, PERMITIR)
    renderCallback()
    expect(await ruta()).toBe(PERMITIR)
    expect(window.sessionStorage.length).toBe(0)
  })

  it("vuelve al destino guardado al canjear el código de Google", async () => {
    window.sessionStorage.setItem(GUARDADO, PERMITIR)
    auth.onAuthStateChange.mockImplementation((avisar: (e: string, s: unknown) => void) => {
      void Promise.resolve().then(() => avisar("SIGNED_IN", SESION))
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    })
    renderCallback("?code=abc")
    expect(await ruta()).toBe(PERMITIR)
  })

  it.each([
    ["la misma persona vuelve", "u1", "/pipeline/op-1"],
    ["otra persona va a Inicio", "otra", "/"],
  ])("si la sesión terminó sola, %s", async (_caso, persona, esperada) => {
    guardarDestinoDeSesion("/pipeline/op-1", persona)
    renderCallback()
    expect(await ruta()).toBe(esperada)
  })

  it("lleva a Inicio sin destino guardado", async () => {
    renderCallback()
    expect(await ruta()).toBe("/")
  })

  it.each(["//evil.com", "https://evil.com", "/\\evil.com", "/pipeline"])(
    "lleva a Inicio si lo guardado es %s",
    async (guardado) => {
      window.sessionStorage.setItem(GUARDADO, guardado)
      renderCallback()
      expect(await ruta()).toBe("/")
    },
  )

  it.each(["%2F%2Fevil.com", "%2F%5Cevil.com", "https%3A%2F%2Fevil.com", "%2F%09%2Fevil.com"])(
    "lleva a Inicio si next es %s",
    async (next) => {
      renderCallback(`?next=${next}`)
      expect(await ruta()).toBe("/")
    },
  )

  it("respeta next cuando es una ruta propia", async () => {
    renderCallback("?next=%2Fcuenta")
    expect(await ruta()).toBe("/cuenta")
  })

  it("Calendar sigue volviendo a Mi cuenta", async () => {
    renderCallback("?next=%2Fcuenta&calendar=1")
    expect(await ruta()).toBe('/cuenta {"calendarOk":true}')
  })

  it("si Google falla borra lo guardado y el regreso al login conserva el destino", async () => {
    window.sessionStorage.setItem(GUARDADO, PERMITIR)
    renderCallback("?error=access_denied")
    expect(window.sessionStorage.length).toBe(0)
    fireEvent.click(screen.getByRole("link", { name: "Volver al login" }))
    await waitFor(async () => expect(await ruta()).toBe(`/login {"volverA":"${PERMITIR}"}`))
  })

  it("completa el acceso si sessionStorage no está disponible", async () => {
    const falla = () => {
      throw new Error("bloqueado")
    }
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(falla)
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(falla)
    renderCallback()
    expect(await ruta()).toBe("/")
  })
})
