import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { SugerenciasCard } from "@/components/bienvenida/SugerenciasCard"
import { apagarModulos, sinConfigurarModulos } from "@/test/modulos"
import type { SugerenciaInicio } from "@/types/inicio-sugerencias"

const getSugerenciasInicio = vi.hoisted(() => vi.fn())

vi.mock("@/lib/api/inicio", () => ({ getSugerenciasInicio }))

beforeAll(() => {
  window.matchMedia ??= (() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as never
})

const sugerencia = (id: string, tipo: SugerenciaInicio["tipo"], titulo: string): SugerenciaInicio => ({
  id,
  tipo,
  prioridad: "alta",
  titulo,
  motivo: "motivo",
  accion: "accion",
  mensaje_sugerido: null,
  enlace: { tipo: tipo === "lead_linkedin_prioritario" ? "lead_linkedin" : "oportunidad", id },
})

function montar() {
  render(
    <MemoryRouter>
      <SugerenciasCard />
    </MemoryRouter>,
  )
}

describe("SugerenciasCard", () => {
  beforeEach(() => {
    sinConfigurarModulos()
    getSugerenciasInicio.mockReset()
    getSugerenciasInicio.mockResolvedValue({
      generado_en: "2026-12-20T10:00:00Z",
      generado_con_ia: false,
      sugerencias: [
        sugerencia("1", "oportunidad_estancada", "Oportunidad parada"),
        sugerencia("2", "lead_linkedin_prioritario", "Lead de LinkedIn"),
      ],
    })
  })

  it("con LinkedIn encendido muestra todas las sugerencias", async () => {
    montar()
    expect(await screen.findByText("Oportunidad parada")).toBeTruthy()
    expect(screen.getByText("Lead de LinkedIn")).toBeTruthy()
  })

  it("con LinkedIn apagado no muestra la sugerencia de un lead de LinkedIn", async () => {
    apagarModulos("linkedin")
    montar()
    expect(await screen.findByText("Oportunidad parada")).toBeTruthy()
    expect(screen.queryByText("Lead de LinkedIn")).toBeNull()
  })
})
