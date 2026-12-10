import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/lib/api-client"
import { AtribucionPage } from "@/pages/AtribucionPage"

const apiFetch = vi.hoisted(() => vi.fn())

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiFetch,
}))

const metricas = {
  leads: 4, oportunidades: 2, ventas: 1, ingreso: 1000, gasto: 200,
  costo_por_lead: 50, costo_por_venta: 200, retorno: 5,
}
const reporte = {
  desde: "2026-09-01", hasta: "2026-11-30", agrupar_por: "fuente", modelo: "primer", truncado: false,
  filas: [
    { ...metricas, fuente: "meta", campana: null },
    { ...metricas, fuente: "sin_atribucion", campana: null, gasto: 0, costo_por_lead: null, costo_por_venta: null, retorno: null },
  ],
  total: metricas,
}
const gasto = [{ id: "g1", plataforma: "meta", campana: null, desde: "2026-11-01", hasta: "2026-11-30", monto: 200, nota: null }]

const publicos = {
  clientes: { incluidos: 0, sin_consentimiento: 7 },
  potenciales: { incluidos: 3, sin_consentimiento: 0 },
}

function responder(path: string, init?: RequestInit) {
  if (path === "/atribucion/publicos") return Promise.resolve(publicos)
  if (init?.method) return Promise.resolve(init.method === "DELETE" ? undefined : {})
  return Promise.resolve(path.startsWith("/atribucion/reporte") ? reporte : gasto)
}

const pedidos = (prefijo: string) => apiFetch.mock.calls.map(([p]) => String(p)).filter((p) => p.startsWith(prefijo))

describe("AtribucionPage", () => {
  beforeEach(() => {
    apiFetch.mockReset()
    apiFetch.mockImplementation(responder)
  })

  it("muestra las fuentes con nombres legibles, el total y un guion donde no se puede dividir", async () => {
    render(<AtribucionPage />)
    expect(await screen.findByText("Sin atribución")).toBeTruthy()
    expect(screen.getAllByText("Meta").length).toBeGreaterThan(0)
    expect(screen.getByText("Total")).toBeTruthy()
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(3)
    expect(pedidos("/atribucion/reporte")).toHaveLength(1)
  })

  it("un público sin nadie con consentimiento no se puede descargar y dice cuántos quedan fuera", async () => {
    render(<AtribucionPage />)
    const clientes = await screen.findByRole("button", { name: "Descargar CSV de clientes" })
    expect((clientes as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/Quedan fuera 7 sin consentimiento/)).toBeTruthy()
    expect((screen.getByRole("button", { name: "Descargar CSV de potenciales" }) as HTMLButtonElement).disabled).toBe(false)
  })

  it("con un rango invertido no pide nada y lo explica", async () => {
    render(<AtribucionPage />)
    await screen.findByText("Total")
    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2030-01-01" } })
    expect(screen.getByText(/rango válido/)).toBeTruthy()
    expect(pedidos("/atribucion/reporte")).toHaveLength(1)
  })

  it("eliminar un gasto pide confirmación y después recarga el reporte", async () => {
    render(<AtribucionPage />)
    fireEvent.click(await screen.findByRole("button", { name: /Eliminar gasto de Meta/ }))
    expect(apiFetch.mock.calls.some(([, init]) => (init as RequestInit)?.method === "DELETE")).toBe(false)
    fireEvent.click(screen.getByRole("button", { name: "Eliminar" }))
    await waitFor(() => expect(pedidos("/atribucion/reporte")).toHaveLength(2))
    expect(apiFetch).toHaveBeenCalledWith("/atribucion/gasto/g1", { method: "DELETE" })
  })

  it("carga un gasto con los datos del formulario", async () => {
    render(<AtribucionPage />)
    await screen.findByText("Total")
    fireEvent.click(screen.getByRole("button", { name: "Cargar gasto" }))
    const dialogo = await screen.findByRole("dialog")
    const campo = (nombre: string) => dialogo.querySelector<HTMLInputElement>(`#gasto-${nombre}`)!
    fireEvent.change(campo("desde"), { target: { value: "2026-11-01" } })
    fireEvent.change(campo("hasta"), { target: { value: "2026-11-30" } })
    fireEvent.change(campo("monto"), { target: { value: "120.5" } })
    fireEvent.submit(campo("monto").closest("form")!)
    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith("/atribucion/gasto", expect.objectContaining({ method: "POST" })))
    const [, init] = apiFetch.mock.calls.find(([p, i]) => p === "/atribucion/gasto" && (i as RequestInit)?.method === "POST")!
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({
      plataforma: "meta", campana: null, desde: "2026-11-01", hasta: "2026-11-30", monto: 120.5, nota: null,
    })
  })

  it("si falta la migración del gasto, el reporte se ve igual y no ofrece cargar", async () => {
    apiFetch.mockImplementation((path: string) =>
      path.startsWith("/atribucion/reporte")
        ? Promise.resolve(reporte)
        : Promise.reject(new ApiError(503, "Falta aplicar la migración 0104 (gasto de pauta)")),
    )
    render(<AtribucionPage />)
    expect(await screen.findByText(/migración 0104/)).toBeTruthy()
    expect(screen.getByText("Total")).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Cargar gasto" })).toBeNull()
  })
})
