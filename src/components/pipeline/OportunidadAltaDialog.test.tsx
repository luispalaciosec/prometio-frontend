import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { OportunidadAltaDialog } from "@/components/pipeline/OportunidadAltaDialog"
import { elegirContacto, rutaContactos } from "@/test/contactos"
import { servidor } from "@/test/mover"
import { PRUEBA_PERU, sinRegional, usarRegional } from "@/test/regional"
import type { Empresa } from "@/types/empresa"
import type { OportunidadCreate } from "@/types/oportunidad"

// jsdom no trae lo que el Select de Radix usa al abrirse.
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => {}
  Element.prototype.scrollIntoView ??= () => {}
})

const contactos = [{ id: "c1", nombre_completo: "Ana", empresa_id: "e1" }]
const empresas = [{ id: "e1", nombre: "Acme" }] as unknown as Empresa[]

function montar(onConfirm: (input: OportunidadCreate) => void = () => {}) {
  render(
    <OportunidadAltaDialog
      open
      enviando={false}
      sinContactos={false}
      empresas={empresas}
      categorias={[]}
      onConfirm={onConfirm}
      onCancel={() => {}}
    />,
  )
}

function descripcion(el: HTMLElement): string {
  return (el.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ")
}

beforeEach(() => {
  sinRegional()
  servidor({ "GET /contactos": rutaContactos(contactos) })
})
afterEach(() => vi.unstubAllGlobals())

describe("Nueva oportunidad: valor estimado escrito", () => {
  it("un valor ambiguo no crea la oportunidad: el mensaje va junto al campo y el foco vuelve a él", async () => {
    const onConfirm = vi.fn()
    montar(onConfirm)
    await elegirContacto("Ana")
    const valor = screen.getByLabelText("Valor estimado")
    fireEvent.change(valor, { target: { value: "1.500" } })
    fireEvent.click(screen.getByRole("button", { name: "Crear" }))
    expect(onConfirm).not.toHaveBeenCalled()
    expect(valor.getAttribute("aria-invalid")).toBe("true")
    expect(descripcion(valor)).toContain("1500,00")
    expect(document.activeElement).toBe(valor)
  })

  it("con el formato de Perú y un valor claro, lo crea", async () => {
    usarRegional(PRUEBA_PERU)
    const onConfirm = vi.fn()
    montar(onConfirm)
    await elegirContacto("Ana")
    fireEvent.change(screen.getByLabelText("Valor estimado"), { target: { value: "1,500.50" } })
    fireEvent.click(screen.getByRole("button", { name: "Crear" }))
    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ valor_referencial: 1500.5 }))
  })
})
