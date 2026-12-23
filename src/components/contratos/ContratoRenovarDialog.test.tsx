import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { ContratoRenovarDialog } from "@/components/contratos/ContratoRenovarDialog"
import { renovarContrato } from "@/lib/api/contrato-recurrente"
import { sinRegional } from "@/test/regional"
import type { ContratoRecurrente } from "@/types/contrato-recurrente"

vi.mock("@/lib/api/contrato-recurrente", () => ({ renovarContrato: vi.fn() }))
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const contrato = (monto: number) =>
  ({
    id: "c1",
    nombre: "Mantenimiento",
    fecha_fin: "2026-12-31",
    lineas: [{ id: "l1", servicio_id: "s1", categoria_servicio_id: null, descripcion: "Soporte", monto_mensual: monto }],
  }) as unknown as ContratoRecurrente

function montar(monto = 500) {
  render(
    <ContratoRenovarDialog contrato={contrato(monto)} servicios={[]} categorias={[]} onRenovado={() => {}} onCancel={() => {}} />,
  )
  fireEvent.click(screen.getByRole("checkbox"))
  return screen.getByLabelText("Subtotal mensual") as HTMLInputElement
}

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never
})

beforeEach(() => {
  vi.clearAllMocks()
  sinRegional()
})

describe("Renovar contrato: montos escritos", () => {
  it("un monto ambiguo no se envía y el foco va al campo", () => {
    const monto = montar()
    fireEvent.change(monto, { target: { value: "1.500" } })
    fireEvent.click(screen.getByRole("button", { name: "Renovar" }))
    expect(renovarContrato).not.toHaveBeenCalled()
    expect(monto.getAttribute("aria-invalid")).toBe("true")
    expect(document.activeElement).toBe(monto)
  })

  it("un monto guardado con tres decimales (5.125) se renueva igual si no se toca", async () => {
    vi.mocked(renovarContrato).mockResolvedValue({ fecha_fin: "2027-12-31" } as never)
    montar(5.125)
    fireEvent.click(screen.getByRole("button", { name: "Renovar" }))
    await waitFor(() => expect(renovarContrato).toHaveBeenCalledTimes(1))
    expect(vi.mocked(renovarContrato).mock.calls[0][1].lineas?.[0].monto_mensual).toBe(5.125)
  })
})
