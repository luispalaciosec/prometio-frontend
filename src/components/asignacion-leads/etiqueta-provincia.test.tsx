import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ReglaDialog } from "@/components/asignacion-leads/ReglaDialog"
import { ReglasAsignacion } from "@/components/asignacion-leads/ReglasAsignacion"
import { SimuladorAsignacion } from "@/components/asignacion-leads/SimuladorAsignacion"
import { PRUEBA_COLOMBIA, sinRegional, usarRegional } from "@/test/regional"
import type { ReglaAsignacion } from "@/types/asignacion-leads"

const REGLA: ReglaAsignacion = {
  id: "r1",
  organizacion_id: "o1",
  orden: 1,
  tipo: "provincia",
  valor: "Antioquia",
  activa: true,
  destinos: [],
}
const nada = () => {}

beforeEach(() => {
  sinRegional()
  // jsdom no lo trae y el Checkbox lo usa dentro de un formulario.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
})

function dialogo() {
  return (
    <ReglaDialog open regla={REGLA} personas={[]} valores={null} guardando={false} onGuardar={nada} onCerrar={nada} />
  )
}

describe("etiqueta de provincia según el país", () => {
  it("fuera de Ecuador dice «Provincia o región»", () => {
    usarRegional(PRUEBA_COLOMBIA)
    render(<SimuladorAsignacion valores={null} />)
    expect(screen.getByLabelText("Provincia o región")).toBeTruthy()
    render(<ReglasAsignacion editable={false} reglas={[REGLA]} personas={[]} valores={null} onCambio={async () => {}} />)
    expect(screen.getByText("Provincia o región", { selector: "p" })).toBeTruthy()
    render(dialogo())
    expect(screen.getByText(/La provincia o región que escribió el lead/)).toBeTruthy()
  })

  it("en Ecuador sigue diciendo «Provincia»", () => {
    render(<SimuladorAsignacion valores={null} />)
    expect(screen.getByLabelText("Provincia")).toBeTruthy()
    render(dialogo())
    expect(screen.getByText(/La provincia que escribió el lead/)).toBeTruthy()
  })
})
