import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { LeadScoreDesglosePanel } from "@/components/pipeline/LeadScoreDesglosePanel"

const desglose = { frescura: 20, seguimiento: 10, primera_respuesta: 8, tamano_deal: 10, fit_empresa: 2 }

describe("LeadScoreDesglosePanel", () => {
  it("sin montos definidos dice por qué el tamaño no aplica y no muestra puntos faltantes", () => {
    render(<LeadScoreDesglosePanel score={70} desglose={{ ...desglose, tamano_deal: null }} />)
    expect(screen.getByText("No aplica: define los montos en Parámetros generales")).toBeTruthy()
    expect(screen.queryByText(/\/ 15/)).toBeNull()
    expect(screen.queryByText(/Sin conversación por Bandeja/)).toBeNull()
  })

  it("la primera respuesta sigue con su propio aviso", () => {
    render(<LeadScoreDesglosePanel score={70} desglose={{ ...desglose, primera_respuesta: null }} />)
    expect(screen.getByText(/Sin conversación por Bandeja/)).toBeTruthy()
    expect(screen.queryByText(/define los montos/)).toBeNull()
  })

  it("con montos muestra los puntos", () => {
    render(<LeadScoreDesglosePanel score={70} desglose={desglose} />)
    expect(screen.getByText("10 / 15")).toBeTruthy()
  })
})
