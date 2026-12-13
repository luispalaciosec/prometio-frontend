import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { CuentaPage } from "@/pages/CuentaPage"
import { useAuthStore } from "@/store/auth-store"

vi.mock("@/lib/supabase", () => ({
  isSupabaseConfigured: true,
  supabase: { auth: { updateUser: vi.fn() } },
}))
vi.mock("@/lib/api/basecamp", () => ({ getEstadoBasecamp: vi.fn() }))
vi.mock("@/lib/api/google-calendar", () => ({ getEstadoCalendar: vi.fn() }))

function conIdentidades(providers: string[]) {
  useAuthStore.setState({
    perfil: null,
    user: { id: "u1", identities: providers.map((provider) => ({ provider })) } as never,
  })
  return render(
    <MemoryRouter>
      <CuentaPage />
    </MemoryRouter>,
  )
}

describe("CuentaPage: contraseña", () => {
  beforeEach(() => {
    useAuthStore.setState({ perfil: null, user: null })
  })

  it("oculta la sección para quien solo entra con Google", () => {
    conIdentidades(["google"])
    expect(screen.queryByRole("heading", { name: "Contraseña" })).toBeNull()
  })

  it("muestra la sección si tiene identidad de correo", () => {
    conIdentidades(["google", "email"])
    expect(screen.getByRole("heading", { name: "Contraseña" })).toBeTruthy()
  })
})
