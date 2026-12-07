import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { UsuariosPage } from "@/pages/UsuariosPage"
import { useAuthStore } from "@/store/auth-store"

const apiFetch = vi.hoisted(() => vi.fn())
const toast = vi.hoisted(() => ({ success: vi.fn(), warning: vi.fn(), info: vi.fn(), error: vi.fn() }))

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiFetch,
}))
vi.mock("sonner", () => ({ toast }))

const vendedora = { id: "p-ana", nombre_completo: "Ana Vendedora", equipo: "ventas", rol_ventas: "vendedor", activo: true }

/** Respuesta simulada de POST /perfiles/{id}/desactivar: nunca se desactiva a nadie real. */
function simularDesactivacion(extra: Record<string, number>) {
  apiFetch.mockImplementation((path: string, init?: RequestInit) => {
    if (path === `/perfiles/${vendedora.id}/desactivar` && init?.method === "POST") {
      return Promise.resolve({ ...vendedora, activo: false, email: "ana@ejemplo.ec", created_at: "2026-01-01", ...extra })
    }
    return Promise.resolve([vendedora])
  })
}

describe("UsuariosPage: avisos al desactivar", () => {
  beforeEach(() => {
    apiFetch.mockReset()
    Object.values(toast).forEach((fn) => fn.mockReset())
    useAuthStore.setState({
      perfil: {
        id: "p-admin",
        organizacion_id: "o",
        nombre_completo: "Admin",
        email: "admin@ejemplo.ec",
        equipo: "administrativo",
        rol_ventas: null,
        tema_preferido: "light",
        activo: true,
        created_at: "",
      },
    })
  })

  async function desactivarAna() {
    render(
      <MemoryRouter>
        <UsuariosPage />
      </MemoryRouter>,
    )
    fireEvent.click(await screen.findByRole("button", { name: "Desactivar" }))
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
  }

  it("cuenta leads y oportunidades reasignados y los que quedaron", async () => {
    simularDesactivacion({ leads_reasignados: 3, leads_sin_reasignar: 1, oportunidades_reasignadas: 2 })
    await desactivarAna()
    expect(toast.success).toHaveBeenCalledWith("Usuario desactivado. Se reasignaron 3 leads y 2 oportunidades.")
    expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining("1 lead quedó sin reasignar"), expect.anything())
    expect(toast.info).toHaveBeenCalledWith(
      "Revisá sus otras oportunidades en Pipeline: no se reparten solas.",
      expect.objectContaining({ action: expect.objectContaining({ label: "Ver en Pipeline" }) }),
    )
  })

  it("sin leads ni oportunidades, solo confirma y recuerda revisar el Pipeline", async () => {
    simularDesactivacion({ leads_reasignados: 0, leads_sin_reasignar: 0 })
    await desactivarAna()
    expect(toast.success).toHaveBeenCalledWith("Usuario desactivado.")
    expect(toast.warning).not.toHaveBeenCalled()
    expect(toast.info).toHaveBeenCalledTimes(1)
  })
})
