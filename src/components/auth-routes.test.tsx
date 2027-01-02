import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { GuestRoute, ProtectedRoute } from "@/components/auth-routes"
import { guardarDestinoDeSesion } from "@/lib/destino"
import { LoginPage } from "@/pages/LoginPage"
import { useAuthStore } from "@/store/auth-store"

const auth = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signInWithOAuth: vi.fn(),
  signOut: vi.fn(),
}))

vi.mock("@/lib/supabase", () => ({ isSupabaseConfigured: true, supabase: { auth } }))
vi.mock("@/lib/formulario-web-urls", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/formulario-web-urls")>()),
  getMarcaPublica: () => Promise.resolve({}),
}))
vi.mock("@/components/mode-toggle", () => ({ ModeToggle: () => null }))

const SESION = { user: { id: "u1" } } as never
const PERMITIR = "/permitir-asistente?solicitud=abc-123"
const GUARDADO = "prometio-destino"

function Aqui() {
  const location = useLocation()
  return <p data-testid="ruta">{location.pathname + location.search}</p>
}

function renderApp(entrada: string) {
  return render(
    <MemoryRouter initialEntries={[entrada]}>
      <Routes>
        <Route
          path="/login"
          element={
            <GuestRoute>
              <LoginPage />
              <Aqui />
            </GuestRoute>
          }
        />
        <Route
          path="*"
          element={
            <ProtectedRoute>
              <Aqui />
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  )
}

function ruta() {
  return screen.getByTestId("ruta").textContent
}

async function entrarConCorreo() {
  fireEvent.change(screen.getByLabelText("Correo"), { target: { value: "a@example.com" } })
  fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "clave-de-prueba" } })
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }))
  await waitFor(() => expect(ruta()).not.toBe("/login"))
}

async function entrarConGoogle() {
  fireEvent.click(screen.getByRole("button", { name: "Continuar con Google" }))
  await waitFor(() => expect(auth.signInWithOAuth).toHaveBeenCalled())
}

beforeEach(() => {
  window.sessionStorage.clear()
  useAuthStore.setState({ session: null, user: null, perfil: null, loading: false })
  auth.signInWithPassword.mockReset()
  auth.signInWithPassword.mockImplementation(async () => {
    act(() => useAuthStore.getState().setSession(SESION))
    return { error: null }
  })
  auth.signInWithOAuth.mockReset()
  auth.signInWithOAuth.mockResolvedValue({ error: null })
  auth.signOut.mockReset()
  auth.signOut.mockResolvedValue({ error: null })
})

describe("volver a donde ibas después de entrar", () => {
  it("vuelve a la pantalla de permiso con su solicitud al entrar con correo", async () => {
    renderApp(PERMITIR)
    expect(ruta()).toBe("/login")
    await entrarConCorreo()
    expect(ruta()).toBe(PERMITIR)
  })

  it("guarda el destino al salir hacia Google y deja elegir la cuenta, sin cambiar la dirección de regreso", async () => {
    renderApp(PERMITIR)
    await entrarConGoogle()
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: { prompt: "select_account" },
      },
    })
    expect(window.sessionStorage.getItem(GUARDADO)).toBe(PERMITIR)
  })

  it("Pipeline sin sesión lleva a Inicio después de entrar, como hasta ahora", async () => {
    renderApp("/pipeline")
    await entrarConCorreo()
    expect(ruta()).toBe("/")
  })

  it("abrir el login directamente lleva a Inicio aunque quedara un destino guardado", async () => {
    window.sessionStorage.setItem(GUARDADO, PERMITIR)
    renderApp("/login")
    await entrarConCorreo()
    expect(ruta()).toBe("/")
    expect(window.sessionStorage.length).toBe(0)
  })

  it("entrar con Google sin destino borra el que hubiera quedado", async () => {
    window.sessionStorage.setItem(GUARDADO, PERMITIR)
    renderApp("/login")
    await entrarConGoogle()
    expect(window.sessionStorage.length).toBe(0)
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    })
  })

  it("si la sesión terminó sola, vuelve a donde estaba y lo olvida", async () => {
    guardarDestinoDeSesion("/pipeline/op-1?vista=notas", "u1")
    renderApp("/login")
    await entrarConCorreo()
    expect(ruta()).toBe("/pipeline/op-1?vista=notas")
    expect(window.sessionStorage.length).toBe(0)
  })

  it("si quien entra es otra persona, va a Inicio y se olvida", async () => {
    guardarDestinoDeSesion("/pipeline/op-1", "otra")
    renderApp("/login")
    await entrarConCorreo()
    expect(ruta()).toBe("/")
    expect(window.sessionStorage.length).toBe(0)
  })

  it("salir a propósito no deja dónde volver", async () => {
    guardarDestinoDeSesion("/pipeline/op-1", "u1")
    await act(() => useAuthStore.getState().signOut())
    renderApp("/login")
    await entrarConCorreo()
    expect(ruta()).toBe("/")
  })

  it("no deja nada guardado si Google no llega a abrirse", async () => {
    auth.signInWithOAuth.mockResolvedValue({ error: new Error("sin red") })
    renderApp(PERMITIR)
    await entrarConGoogle()
    expect(await screen.findByText("sin red")).toBeTruthy()
    expect(window.sessionStorage.length).toBe(0)
  })

  it("entra igual si sessionStorage no está disponible", async () => {
    const falla = () => {
      throw new Error("bloqueado")
    }
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(falla)
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(falla)
    renderApp(PERMITIR)
    await entrarConCorreo()
    expect(ruta()).toBe(PERMITIR)
  })

  it("cerrar sesión borra el destino guardado", async () => {
    window.sessionStorage.setItem(GUARDADO, PERMITIR)
    await act(() => useAuthStore.getState().signOut())
    expect(window.sessionStorage.length).toBe(0)
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "global" })
  })

  it("un cierre local que tarda no borra la sesión de quien entró mientras tanto", async () => {
    let terminar = () => {}
    auth.signOut.mockReturnValue(new Promise((listo) => (terminar = () => listo({ error: null }))))
    useAuthStore.setState({ session: { user: { id: "u0" } } as never })
    const cierre = useAuthStore.getState().signOut("local")
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" })
    act(() => useAuthStore.getState().setSession(SESION))
    window.sessionStorage.setItem(GUARDADO, PERMITIR)
    terminar()
    await act(() => cierre)
    expect(useAuthStore.getState().session).toBe(SESION)
    expect(window.sessionStorage.getItem(GUARDADO)).toBe(PERMITIR)
  })
})
