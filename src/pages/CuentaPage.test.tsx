import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { CuentaPage } from "@/pages/CuentaPage"
import { getEstadoBasecamp } from "@/lib/api/basecamp"
import { getEstadoCalendar } from "@/lib/api/google-calendar"
import { useAuthStore } from "@/store/auth-store"

vi.mock("@/lib/supabase", () => ({
  isSupabaseConfigured: true,
  supabase: { auth: { updateUser: vi.fn() } },
}))
vi.mock("@/lib/api/basecamp", () => ({ getEstadoBasecamp: vi.fn() }))
vi.mock("@/lib/api/google-calendar", () => ({ getEstadoCalendar: vi.fn() }))
vi.mock("@/components/cuenta/AsistenteIA", () => ({
  AsistenteIA: ({ administra }: { administra: boolean }) => <p>asistente {administra ? "administra" : "usa"}</p>,
}))

const { getMiPerfil, actualizarMiPerfil } = vi.hoisted(() => ({
  getMiPerfil: vi.fn(),
  actualizarMiPerfil: vi.fn(),
}))
vi.mock("@/lib/api/perfil-admin", () => ({ getMiPerfil, actualizarMiPerfil }))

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
    getMiPerfil.mockResolvedValue({ telefono: null, linkedin_url: null })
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

describe("CuentaPage: teléfono y LinkedIn", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAuthStore.setState({ perfil: null, user: null })
    getMiPerfil.mockResolvedValue({ telefono: "0991112222", linkedin_url: null })
  })

  it("guarda solo el teléfono cuando es lo único que cambió", async () => {
    actualizarMiPerfil.mockResolvedValue({ telefono: "+593 99 333 4444", linkedin_url: null })
    conIdentidades(["google"])
    const campo = (await screen.findByLabelText("Teléfono")) as HTMLInputElement
    await waitFor(() => expect(campo.value).toBe("0991112222"))
    fireEvent.change(campo, { target: { value: " +593 99 333 4444 " } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
    await waitFor(() => expect(actualizarMiPerfil).toHaveBeenCalledTimes(1))
    expect(actualizarMiPerfil).toHaveBeenCalledWith({ telefono: "+593 99 333 4444" })
  })

  it("muestra el mensaje del backend cuando rechaza el dato", async () => {
    actualizarMiPerfil.mockRejectedValue(new Error("El LinkedIn debe empezar con https://"))
    conIdentidades(["google"])
    const campo = (await screen.findByLabelText("LinkedIn")) as HTMLInputElement
    await waitFor(() => expect(campo.disabled).toBe(false))
    fireEvent.change(campo, { target: { value: "http://linkedin.com/in/yo" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
    expect((await screen.findByRole("alert")).textContent).toContain("El LinkedIn debe empezar con https://")
  })
})

describe("CuentaPage: asistente de IA", () => {
  beforeEach(() => {
    getMiPerfil.mockResolvedValue({ telefono: null, linkedin_url: null })
    vi.mocked(getEstadoCalendar).mockReturnValue(new Promise(() => {}))
    vi.mocked(getEstadoBasecamp).mockReturnValue(new Promise(() => {}))
  })

  it.each([
    ["administrativo", "asistente administra"],
    ["ventas", "asistente usa"],
    ["marketing", null],
    ["proveedores", null],
  ])("equipo %s: %s", (equipo, esperado) => {
    useAuthStore.setState({ user: null, perfil: { id: "u1", equipo, rol_ventas: null } as never })
    render(
      <MemoryRouter>
        <CuentaPage />
      </MemoryRouter>,
    )
    expect(screen.queryByText(/^asistente/)?.textContent ?? null).toBe(esperado)
  })
})
