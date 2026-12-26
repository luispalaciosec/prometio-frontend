import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AuditoriaPage } from "@/pages/AuditoriaPage"

const apiFetch = vi.hoisted(() => vi.fn())

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiFetch,
}))
vi.mock("@/lib/api/perfiles", () => ({ listPerfiles: vi.fn().mockResolvedValue([]) }))

const FILA = {
  id: "a1", perfil_nombre: "Ana", perfil_email: null, accion: "oportunidad.desactivar", entidad_tipo: "oportunidad",
  entidad_id: "12345678-0000", ip: null, resultado: "exito", created_at: "2026-12-01T10:00:00Z",
}

/** Responde una fila y, si se pasa, el total real en la cabecera. */
function responder(total: string | null) {
  apiFetch.mockImplementation(async (_path: string, _init: unknown, alRecibir?: (r: Response) => void) => {
    alRecibir?.(new Response(null, { headers: total === null ? {} : { "X-Total-Count": total } }))
    return [FILA]
  })
}

const pedidosAuditoria = () => apiFetch.mock.calls.map(([path]) => String(path)).filter((p) => p.startsWith("/auditoria"))

describe("AuditoriaPage", () => {
  beforeEach(() => {
    apiFetch.mockReset()
    apiFetch.mockResolvedValue([])
  })

  it("pide la auditoría una sola vez al montar", async () => {
    render(<AuditoriaPage />)
    await waitFor(() => expect(pedidosAuditoria()).toHaveLength(1))
    // Un tick más: si el efecto se redisparara, aparecería un segundo pedido.
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(pedidosAuditoria()).toHaveLength(1)
  })

  it("no pide al tipear; pide una vez al filtrar, con el filtro", async () => {
    render(<AuditoriaPage />)
    await waitFor(() => expect(pedidosAuditoria()).toHaveLength(1))

    fireEvent.change(screen.getByLabelText("Acción"), { target: { value: "oportunidad.desactivar" } })
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(pedidosAuditoria()).toHaveLength(1)

    fireEvent.click(screen.getByRole("button", { name: "Filtrar" }))
    await waitFor(() => expect(pedidosAuditoria()).toHaveLength(2))
    expect(pedidosAuditoria()[1]).toContain("accion=oportunidad.desactivar")
  })

  it("avisa cuando hay más registros de los que muestra", async () => {
    responder("2500")
    render(<AuditoriaPage />)
    const aviso = await screen.findByText(/más recientes de/)
    expect(aviso.textContent?.replace(/\D/g, "")).toBe("12500")
    expect(aviso.textContent).toContain("Usa los filtros")
  })

  it.each([["1"], [null]])("no avisa si están todos o el servidor no manda el total (%s)", async (total) => {
    responder(total)
    render(<AuditoriaPage />)
    await screen.findByText("oportunidad.desactivar")
    expect(screen.queryByText(/más recientes de/)).toBeNull()
  })
})
