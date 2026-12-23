import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { OportunidadEditarDialog } from "@/components/pipeline/OportunidadEditarDialog"
import { PRUEBA_PERU, sinRegional, usarRegional } from "@/test/regional"
import type { OportunidadKanban, OportunidadUpdate } from "@/types/oportunidad"

const oportunidad = {
  id: "o1",
  nombre: "Renovación",
  contacto_id: "c1",
  empresa_id: "e1",
  valor_referencial: 1500.5,
  valor_cotizado: null,
  categoria_interes_id: null,
  contacto: { id: "c1", nombre_completo: "Ana" },
  empresa: { id: "e1", nombre: "Acme" },
} as unknown as OportunidadKanban

function montar(onConfirm: (input: OportunidadUpdate) => void = () => {}, base: OportunidadKanban = oportunidad) {
  render(
    <OportunidadEditarDialog
      open
      enviando={false}
      oportunidad={base}
      contactos={[]}
      empresas={[]}
      categorias={[]}
      onConfirm={onConfirm}
      onCancel={() => {}}
    />,
  )
  return screen.getByLabelText("Valor estimado") as HTMLInputElement
}

function descripcion(el: HTMLElement): string {
  return (el.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ")
}

beforeEach(() => sinRegional())

describe("Editar oportunidad: valor estimado escrito", () => {
  it("muestra el valor guardado con la coma decimal de la empresa", () => {
    expect(montar().value).toBe("1500,5")
  })

  it("con el formato de Perú, con punto", () => {
    usarRegional(PRUEBA_PERU)
    expect(montar().value).toBe("1500.5")
  })

  it("el valor guardado se vuelve a guardar igual", () => {
    const onConfirm = vi.fn()
    montar(onConfirm)
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ valor_referencial: 1500.5 }))
  })

  it("un valor ambiguo no se guarda: el mensaje explica cómo escribirlo, queda atado al campo y el foco va al campo", () => {
    const onConfirm = vi.fn()
    const valor = montar(onConfirm)
    fireEvent.change(valor, { target: { value: "1.500" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
    expect(onConfirm).not.toHaveBeenCalled()
    expect(valor.getAttribute("aria-invalid")).toBe("true")
    expect(descripcion(valor)).toContain("1500,00")
    expect(descripcion(valor)).toContain("1,5")
    expect(document.activeElement).toBe(valor)
  })

  it("al corregirlo desaparece el mensaje y se guarda el valor leído", () => {
    const onConfirm = vi.fn()
    const valor = montar(onConfirm)
    fireEvent.change(valor, { target: { value: "1.500" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
    fireEvent.change(valor, { target: { value: "1.500,25" } })
    expect(descripcion(valor)).toBe("")
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ valor_referencial: 1500.25 }))
  })

  it("vacío guarda sin valor y un texto que no es número se explica", () => {
    const onConfirm = vi.fn()
    const valor = montar(onConfirm)
    fireEvent.change(valor, { target: { value: "" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ valor_referencial: null }))
    onConfirm.mockClear()
    fireEvent.change(valor, { target: { value: "mucho" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
    expect(onConfirm).not.toHaveBeenCalled()
    expect(descripcion(valor)).toContain("«mucho»")
  })

  it("un valor guardado con tres decimales (5.125) se guarda igual si no se toca", () => {
    const onConfirm = vi.fn()
    const valor = montar(onConfirm, { ...oportunidad, valor_referencial: 5.125 } as unknown as OportunidadKanban)
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ valor_referencial: 5.125 }))
    expect(valor.getAttribute("aria-invalid")).not.toBe("true")
  })

  it("si se toca y queda en el mismo texto ambiguo, deja de ser el original y se pide aclararlo", () => {
    const onConfirm = vi.fn()
    const valor = montar(onConfirm, { ...oportunidad, valor_referencial: 5.125 } as unknown as OportunidadKanban)
    fireEvent.change(valor, { target: { value: "5,126" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
    expect(onConfirm).not.toHaveBeenCalled()
  })
})
