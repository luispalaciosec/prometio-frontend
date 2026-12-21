import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { ContratoNuevoDialog } from "@/components/contratos/ContratoNuevoDialog"
import { listContactos } from "@/lib/api/contacto"
import { createContrato } from "@/lib/api/contrato-recurrente"
import { listEmpresas } from "@/lib/api/empresa"
import { listOportunidadesLookup } from "@/lib/api/oportunidad"
import { sinRegional } from "@/test/regional"

vi.mock("@/lib/api/contrato-recurrente", () => ({ createContrato: vi.fn() }))
vi.mock("@/lib/api/contacto", () => ({ listContactos: vi.fn() }))
vi.mock("@/lib/api/empresa", () => ({ listEmpresas: vi.fn() }))
vi.mock("@/lib/api/oportunidad", () => ({ listOportunidadesLookup: vi.fn() }))
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => {}
  Element.prototype.scrollIntoView ??= () => {}
})

beforeEach(() => {
  vi.clearAllMocks()
  sinRegional()
  vi.mocked(listEmpresas).mockResolvedValue([{ id: "e1", nombre: "Acme" }] as never)
  vi.mocked(listOportunidadesLookup).mockResolvedValue([] as never)
  vi.mocked(listContactos).mockResolvedValue([{ id: "c1", nombre_completo: "Ana" }] as never)
})

function abrirSelect(trigger: HTMLElement) {
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: "mouse" })
}

describe("Nuevo contrato: montos escritos", () => {
  it("un monto ambiguo no crea el contrato y el foco va al campo", async () => {
    render(
      <ContratoNuevoDialog
        open
        servicios={[]}
        categorias={[{ id: "k1", nombre: "Soporte", activo: true }] as never}
        onCreated={() => {}}
        onCancel={() => {}}
      />,
    )
    fireEvent.click(await screen.findByRole("button", { name: /Empresa/ }).catch(() => screen.getByRole("combobox", { name: /Empresa/ })))
    fireEvent.click(await screen.findByRole("option", { name: "Acme" }))
    await waitFor(() => expect(listContactos).toHaveBeenCalled())
    abrirSelect(screen.getByRole("combobox", { name: "Contacto" }))
    fireEvent.click(await screen.findByRole("option", { name: "Ana" }))
    fireEvent.change(screen.getByLabelText("Nombre del contrato"), { target: { value: "Soporte 2027" } })
    fireEvent.change(screen.getByLabelText("Inicio"), { target: { value: "2027-01-01" } })
    fireEvent.change(screen.getByLabelText("Fin"), { target: { value: "2027-12-31" } })
    abrirSelect(screen.getByRole("combobox", { name: "Categoría" }))
    fireEvent.click(await screen.findByRole("option", { name: "Soporte" }))
    fireEvent.change(screen.getByLabelText("Descripción"), { target: { value: "Soporte mensual" } })
    const monto = screen.getByLabelText("Subtotal mensual") as HTMLInputElement
    fireEvent.change(monto, { target: { value: "1.500" } })
    fireEvent.click(screen.getByRole("button", { name: /Crear/ }))
    expect(createContrato).not.toHaveBeenCalled()
    expect(monto.getAttribute("aria-invalid")).toBe("true")
    expect(document.activeElement).toBe(monto)
  })
})
