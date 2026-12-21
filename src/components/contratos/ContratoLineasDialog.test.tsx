import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ContratoLineasDialog } from "@/components/contratos/ContratoLineasDialog"
import { reemplazarLineasContrato } from "@/lib/api/contrato-recurrente"
import { PRUEBA_PERU, sinRegional, usarRegional } from "@/test/regional"
import type { ContratoRecurrente } from "@/types/contrato-recurrente"

vi.mock("@/lib/api/contrato-recurrente", () => ({ reemplazarLineasContrato: vi.fn() }))
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const contrato = {
  id: "c1",
  nombre: "Mantenimiento",
  lineas: [
    { id: "l1", servicio_id: "s1", categoria_servicio_id: null, descripcion: "Soporte", monto_mensual: 500 },
  ],
} as unknown as ContratoRecurrente

function montar(c: ContratoRecurrente = contrato) {
  render(
    <ContratoLineasDialog
      contrato={c}
      servicios={[]}
      categorias={[]}
      onGuardado={() => {}}
      onCancel={() => {}}
    />,
  )
  return screen.getByLabelText("Subtotal mensual") as HTMLInputElement
}

/** Texto de los elementos a los que apunta aria-describedby. */
function descripcion(el: HTMLElement): string {
  return (el.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ")
}

beforeEach(() => {
  vi.clearAllMocks()
  sinRegional()
})

describe("Editar líneas de un contrato: monto escrito", () => {
  it("un monto ambiguo no se guarda: dice cómo escribirlo, queda atado al campo y el foco va al campo", () => {
    const monto = montar()
    fireEvent.change(monto, { target: { value: "1.500" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar líneas" }))

    expect(reemplazarLineasContrato).not.toHaveBeenCalled()
    expect(monto.getAttribute("aria-invalid")).toBe("true")
    const mensaje = descripcion(monto)
    expect(mensaje).toContain("«1.500»")
    expect(mensaje).toContain("1500,00") // Ecuador: coma decimal
    expect(mensaje).toContain("1,5")
    expect(document.activeElement).toBe(monto)
  })

  it("con el formato de Perú el mensaje usa el punto decimal", () => {
    usarRegional(PRUEBA_PERU)
    const monto = montar()
    fireEvent.change(monto, { target: { value: "1,500" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar líneas" }))
    expect(reemplazarLineasContrato).not.toHaveBeenCalled()
    expect(descripcion(monto)).toContain("1500.00")
  })

  it("al corregir el monto el mensaje desaparece y se guarda lo que se leyó", async () => {
    vi.mocked(reemplazarLineasContrato).mockResolvedValue({} as never)
    const monto = montar()
    fireEvent.change(monto, { target: { value: "1.500" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar líneas" }))
    fireEvent.change(monto, { target: { value: "1.500,50" } })
    expect(monto.getAttribute("aria-invalid")).not.toBe("true")
    expect(descripcion(monto)).toBe("")
    fireEvent.click(screen.getByRole("button", { name: "Guardar líneas" }))
    await waitFor(() => expect(reemplazarLineasContrato).toHaveBeenCalledTimes(1))
    expect(vi.mocked(reemplazarLineasContrato).mock.calls[0][1][0].monto_mensual).toBe(1500.5)
  })

  it("el monto de un contrato ya guardado se muestra con la coma de la empresa y se vuelve a leer igual", () => {
    const monto = montar()
    expect(monto.value).toBe("500")
  })

  it("un monto que no es un número también se explica junto al campo", () => {
    const monto = montar()
    fireEvent.change(monto, { target: { value: "abc" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar líneas" }))
    expect(reemplazarLineasContrato).not.toHaveBeenCalled()
    expect(descripcion(monto)).toMatch(/1500,50/)
    expect(document.activeElement).toBe(monto)
  })

  it("un monto guardado con tres decimales (5.125) se guarda igual si no se toca", async () => {
    vi.mocked(reemplazarLineasContrato).mockResolvedValue({} as never)
    montar({
      ...contrato,
      lineas: [{ id: "l1", servicio_id: "s1", categoria_servicio_id: null, descripcion: "Soporte", monto_mensual: 5.125 }],
    } as unknown as ContratoRecurrente)
    fireEvent.click(screen.getByRole("button", { name: "Guardar líneas" }))
    await waitFor(() => expect(reemplazarLineasContrato).toHaveBeenCalledTimes(1))
    expect(vi.mocked(reemplazarLineasContrato).mock.calls[0][1][0].monto_mensual).toBe(5.125)
  })

  it("el total muestra «—» mientras una línea no se pueda leer, y vuelve al total cuando se aclara", () => {
    const monto = montar()
    expect(screen.getByText(/Subtotal mensual \(sin IVA\)/).textContent).toContain("$500,00")
    fireEvent.change(monto, { target: { value: "1.500" } })
    expect(screen.getByText(/Subtotal mensual \(sin IVA\)/).textContent).toContain("—")
    expect(screen.getByText(/Subtotal mensual \(sin IVA\)/).textContent).not.toContain("$")
    fireEvent.change(monto, { target: { value: "1500,50" } })
    expect(screen.getByText(/Subtotal mensual \(sin IVA\)/).textContent).toContain("$1.500,50")
  })
})
