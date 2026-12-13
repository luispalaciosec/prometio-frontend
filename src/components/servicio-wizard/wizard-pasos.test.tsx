import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { PasoConfigFee } from "@/components/servicio-wizard/wizard-pasos"

describe("PasoConfigFee", () => {
  it("muestra etiquetas y ayudas en español, sin textos pendientes", () => {
    render(<PasoConfigFee draft={{} as never} setDraft={vi.fn()} />)

    expect(screen.getByLabelText("Monto del fee (USD)")).toBeTruthy()
    expect(screen.getByLabelText("Duración mínima")).toBeTruthy()
    expect(screen.getByLabelText("Ciclo de renovación")).toBeTruthy()
    expect(screen.getByText("Cuántos ciclos como mínimo. Aparece en el documento de alcance.")).toBeTruthy()
    expect(screen.queryByText(/pendiente de definir/i)).toBeNull()
    expect(screen.queryByText("ciclo_renovacion")).toBeNull()
  })
})
