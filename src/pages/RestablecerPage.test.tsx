import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { RestablecerPage } from "@/pages/RestablecerPage"

const auth = vi.hoisted(() => ({
  verifyOtp: vi.fn(),
  getSession: vi.fn(),
  updateUser: vi.fn(),
  onAuthStateChange: vi.fn(),
}))

vi.mock("@/lib/supabase", () => ({
  isSupabaseConfigured: true,
  supabase: { auth },
}))
vi.mock("@/components/mode-toggle", () => ({ ModeToggle: () => null }))

function renderPage(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/restablecer" element={<RestablecerPage />} />
        <Route path="/" element={<p>inicio</p>} />
        <Route path="/login" element={<p>login</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

const MENSAJE_VENCIDO = "El enlace venció o ya se usó. Pide otro desde el inicio de sesión."

describe("RestablecerPage", () => {
  beforeEach(() => {
    Object.values(auth).forEach((fn) => fn.mockReset())
    auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } })
    auth.getSession.mockResolvedValue({ data: { session: null } })
    auth.updateUser.mockResolvedValue({ error: null })
  })

  it("canjea el token_hash y muestra el formulario", async () => {
    auth.verifyOtp.mockResolvedValue({ error: null })
    renderPage("/restablecer?token_hash=abc&type=recovery")

    expect(await screen.findByLabelText("Confirmar contraseña")).toBeTruthy()
    expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: "abc", type: "recovery" })
  })

  it("muestra enlace vencido si verifyOtp falla", async () => {
    auth.verifyOtp.mockResolvedValue({ error: new Error("expired") })
    renderPage("/restablecer?token_hash=abc&type=recovery")

    expect(await screen.findByText(MENSAJE_VENCIDO)).toBeTruthy()
    expect(screen.getByText("Este enlace ya no sirve.")).toBeTruthy()
    expect(screen.queryByText(/Elige la contraseña/)).toBeNull()
    expect(screen.getByRole("link", { name: "Ir al inicio de sesión" })).toBeTruthy()
  })

  it("muestra enlace vencido sin parámetros ni sesión", async () => {
    renderPage("/restablecer")

    expect(await screen.findByText(MENSAJE_VENCIDO)).toBeTruthy()
    expect(auth.verifyOtp).not.toHaveBeenCalled()
  })

  it("usa la sesión ya existente (caso PKCE) y muestra el formulario", async () => {
    auth.getSession.mockResolvedValue({ data: { session: { user: { id: "u1" } } } })
    renderPage("/restablecer")

    expect(await screen.findByLabelText("Confirmar contraseña")).toBeTruthy()
    expect(auth.verifyOtp).not.toHaveBeenCalled()
  })

  it("rechaza contraseñas distintas sin llamar a Supabase", async () => {
    auth.verifyOtp.mockResolvedValue({ error: null })
    renderPage("/restablecer?token_hash=abc&type=recovery")

    fireEvent.change(await screen.findByLabelText("Contraseña"), { target: { value: "12345678" } })
    fireEvent.change(screen.getByLabelText("Confirmar contraseña"), { target: { value: "87654321" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar contraseña" }))

    expect(await screen.findByText("Las contraseñas no coinciden.")).toBeTruthy()
    expect(auth.updateUser).not.toHaveBeenCalled()
  })

  it("guarda la contraseña y navega al inicio", async () => {
    auth.verifyOtp.mockResolvedValue({ error: null })
    renderPage("/restablecer?token_hash=abc&type=recovery")

    fireEvent.change(await screen.findByLabelText("Contraseña"), { target: { value: "12345678" } })
    fireEvent.change(screen.getByLabelText("Confirmar contraseña"), { target: { value: "12345678" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar contraseña" }))

    await waitFor(() => expect(screen.getByText("inicio")).toBeTruthy())
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "12345678" })
  })
})
