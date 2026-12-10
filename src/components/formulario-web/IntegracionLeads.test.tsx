import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { IntegracionLeads } from "@/components/formulario-web/IntegracionLeads"

const apiFetch = vi.hoisted(() => vi.fn())

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiFetch,
}))

const ventas = { activo: false, desde: null, meta_configurado: true, enviadas: 0, con_error: 0 }

describe("IntegracionLeads", () => {
  beforeEach(() => {
    apiFetch.mockReset()
    apiFetch.mockImplementation((path: string, init?: RequestInit) => {
      if (path === "/config/leads-entrada") return Promise.resolve({ configurada: false })
      if (path === "/config/leads-entrada/clave") return Promise.resolve({ clave: "pk_leads_abc" })
      return Promise.resolve(init?.method ? { ...ventas, activo: true } : ventas)
    })
  })

  const enviados = () => apiFetch.mock.calls.filter(([, init]) => init?.method === "POST").map(([path]) => path)

  it("muestra la clave recién generada", async () => {
    render(<IntegracionLeads />)
    fireEvent.click(await screen.findByRole("button", { name: "Generar clave" }))
    expect(await screen.findByDisplayValue("pk_leads_abc")).toBeTruthy()
  })

  it("no envía ventas a Meta sin confirmar", async () => {
    render(<IntegracionLeads />)
    fireEvent.click(await screen.findByRole("button", { name: "Activar" }))
    expect(enviados()).toEqual([])
    fireEvent.click(screen.getByRole("button", { name: "Activar envío" }))
    expect(await screen.findByText("Activado")).toBeTruthy()
    expect(enviados()).toEqual(["/config/ventas-meta"])
  })
})
