import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { OportunidadDetalle } from "@/components/pipeline/OportunidadDetalle"
import type { OportunidadKanban } from "@/types/oportunidad"

const oportunidad = {
  id: "o1",
  nombre: "Deal",
  etapa: "demo_hecha",
  activo: true,
  probabilidad_cierre: 10,
  valor_referencial: null,
  valor_cotizado: null,
  categoria_interes_nombre: null,
  contacto: { id: "c", nombre_completo: "Contacto" },
  empresa: { id: "e", nombre: "Empresa" },
  ejecutivo: { id: "p", nombre_completo: "Ejecutivo" },
} as unknown as OportunidadKanban

const montar = (seAvanzaCuando?: string | null) =>
  render(
    <OportunidadDetalle
      oportunidad={oportunidad}
      etapaNombre="Demo hecha"
      seAvanzaCuando={seAvanzaCuando}
      servicios={[]}
      causaPrincipal={null}
      causaSecundaria={null}
      puedeAjustarProbabilidad={false}
      onGuardarProbabilidad={vi.fn()}
    />,
  )

describe("OportunidadDetalle", () => {
  it("dice cuándo se avanza de su etapa, si la etapa lo define", () => {
    montar("Acepta la reunión")
    expect(screen.getByText("Se avanza cuando…")).toBeTruthy()
    expect(screen.getByText("Acepta la reunión")).toBeTruthy()
  })

  it("sin texto (o backend anterior) no muestra el campo", () => {
    montar(undefined)
    expect(screen.queryByText("Se avanza cuando…")).toBeNull()
  })
})
