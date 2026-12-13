import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { LoginPage } from "@/pages/LoginPage"

const getMarcaPublica = vi.hoisted(() => vi.fn())
const auth = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn(),
  signInWithPassword: vi.fn(),
  signInWithOAuth: vi.fn(),
}))
const toastError = vi.hoisted(() => vi.fn())

vi.mock("@/lib/supabase", () => ({ isSupabaseConfigured: true, supabase: { auth } }))
vi.mock("sonner", () => ({ toast: { error: toastError, success: vi.fn() } }))

vi.mock("@/lib/formulario-web-urls", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/formulario-web-urls")>()),
  getMarcaPublica,
}))

vi.mock("@/components/mode-toggle", () => ({ ModeToggle: () => null }))

function renderLogin() {
  return render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )
}

describe("LoginPage: texto con el nombre de la empresa", () => {
  beforeEach(() => {
    getMarcaPublica.mockReset()
    window.localStorage.clear()
  })

  it("nombra a la empresa cuando la marca pública trae el nombre", async () => {
    getMarcaPublica.mockResolvedValue({ nombre: "Stackio" })
    renderLogin()
    expect(await screen.findByText("Accede con tu correo de Stackio o con Google.")).toBeTruthy()
  })

  it("usa el texto neutro si la marca no trae nombre", async () => {
    getMarcaPublica.mockResolvedValue({})
    renderLogin()
    expect(await screen.findByText("Accede con tu correo o con Google.")).toBeTruthy()
  })

  it("usa el texto neutro si la llamada falla", async () => {
    getMarcaPublica.mockRejectedValue(new Error("red"))
    renderLogin()
    expect(await screen.findByText("Accede con tu correo o con Google.")).toBeTruthy()
  })

  it("pinta de inmediato el nombre cacheado, sin esperar la petición", () => {
    window.localStorage.setItem("prometio-marca-nombre", "Geeks Ecuador")
    getMarcaPublica.mockReturnValue(new Promise(() => {}))
    renderLogin()
    expect(screen.getByText("Accede con tu correo de Geeks Ecuador o con Google.")).toBeTruthy()
  })
})

describe("LoginPage: recuperar contraseña", () => {
  beforeEach(() => {
    getMarcaPublica.mockReset()
    getMarcaPublica.mockResolvedValue({})
    window.localStorage.clear()
    auth.resetPasswordForEmail.mockReset()
  })

  it("muestra el mensaje neutro aunque el correo no exista", async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null })
    renderLogin()

    fireEvent.click(await screen.findByRole("button", { name: "¿Olvidaste tu contraseña?" }))
    fireEvent.change(screen.getByLabelText("Correo"), { target: { value: "nadie@example.com" } })
    fireEvent.click(screen.getByRole("button", { name: "Enviar enlace" }))

    expect(
      await screen.findByText("Si ese correo tiene cuenta, te llegará un enlace para crear una contraseña nueva."),
    ).toBeTruthy()
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("nadie@example.com", {
      redirectTo: `${window.location.origin}/restablecer`,
    })
  })

  it("envía el correo sin espacios sobrantes", async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null })
    renderLogin()

    fireEvent.click(await screen.findByRole("button", { name: "¿Olvidaste tu contraseña?" }))
    fireEvent.change(screen.getByLabelText("Correo"), { target: { value: "  nadie@example.com  " } })
    fireEvent.click(screen.getByRole("button", { name: "Enviar enlace" }))

    await waitFor(() =>
      expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("nadie@example.com", expect.anything()),
    )
  })

  it("avisa con un toast si falla el envío y no muestra el mensaje neutro", async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ data: null, error: new Error("Demasiados intentos") })
    renderLogin()

    fireEvent.click(await screen.findByRole("button", { name: "¿Olvidaste tu contraseña?" }))
    fireEvent.change(screen.getByLabelText("Correo"), { target: { value: "a@example.com" } })
    fireEvent.click(screen.getByRole("button", { name: "Enviar enlace" }))

    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Demasiados intentos"))
    expect(screen.queryByText(/te llegará un enlace/)).toBeNull()
  })
})
