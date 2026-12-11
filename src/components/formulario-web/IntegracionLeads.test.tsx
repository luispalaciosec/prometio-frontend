import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { IntegracionLeads } from "@/components/formulario-web/IntegracionLeads"

const apiFetch = vi.hoisted(() => vi.fn())

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiFetch,
}))

const leads = {
  conectada: false, pagina_id: null, pagina_nombre: null, app_secret_configurado: false,
  token_verificacion: "verifica", recibidos: 0, pendientes: 0, ultimo_error: null,
}
const ventas = { activo: false, desde: null, meta_configurado: true, enviadas: 0, con_error: 0 }

describe("IntegracionLeads", () => {
  beforeEach(() => {
    apiFetch.mockReset()
    apiFetch.mockImplementation((path: string, init?: RequestInit) => {
      if (path === "/config/meta-leads") {
        return Promise.resolve(init?.method ? { ...leads, conectada: true, pagina_nombre: "Geeks" } : leads)
      }
      return Promise.resolve(init?.method ? { ...ventas, activo: true } : ventas)
    })
  })

  const enviados = () => apiFetch.mock.calls.filter(([, init]) => init?.method === "POST").map(([path]) => path)

  it("conecta la página con los datos escritos", async () => {
    render(<IntegracionLeads />)
    fireEvent.change(await screen.findByLabelText("ID de la página de Facebook"), { target: { value: "123456" } })
    fireEvent.change(screen.getByLabelText("Clave secreta de la app"), { target: { value: "s".repeat(32) } })
    fireEvent.change(screen.getByLabelText("Token del usuario del sistema"), { target: { value: "t".repeat(40) } })
    fireEvent.click(screen.getByRole("button", { name: "Conectar página" }))
    expect(await screen.findByText("Conectada: Geeks")).toBeTruthy()
    const [, init] = apiFetch.mock.calls.find(([path, i]) => path === "/config/meta-leads" && i?.method === "POST")!
    expect(JSON.parse(String(init?.body))).toEqual({ pagina_id: "123456", app_secret: "s".repeat(32), token: "t".repeat(40) })
    expect(screen.queryByLabelText("Clave secreta de la app")).toBeNull()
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
