import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { LineaCalculoVivo } from "@/components/pipeline/LineaCalculoVivo"

const CALCULO = { precio_venta_base: 100, subtotal_con_comision: 113, total_linea: 129.95 }

describe("LineaCalculoVivo", () => {
  it.each([
    [true, "Precio de venta base"],
    [false, "Precio directo"],
  ])("usa nombres legibles (con proveedor: %s)", (conProveedor, primero) => {
    render(<LineaCalculoVivo calculo={CALCULO} cantidad={1} conProveedor={conProveedor} />)
    expect(screen.getByText(primero)).toBeTruthy()
    expect(screen.getByText("Con comisión")).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/[a-z]_[a-z]/)
  })
})
