import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { DashboardForecast } from "@/components/dashboard/DashboardForecast"
import type { MetasComerciales } from "@/types/dashboard"

const metas = (extra: Partial<MetasComerciales> = {}): MetasComerciales => ({
  periodo_tipo: "mensual",
  fecha_inicio: "2026-12-01",
  fecha_fin: "2026-12-31",
  meta_total: 10_000,
  valor_cerrado_total: 4_000,
  avance_total_pct: 40,
  por_vendedor: [],
  ...extra,
})

function montar(m: MetasComerciales, soloLoPropio = false) {
  render(
    <DashboardForecast
      metas={m}
      pendiente={{ monto: 0, cantidad: 0 }}
      oportunidades={null}
      todasOportunidades={null}
      etapas={null}
      proyeccion={null}
      soloLoPropio={soloLoPropio}
    />,
  )
}

describe("DashboardForecast", () => {
  it("sin campos nuevos habla de lo facturado en Contífico como hoy", () => {
    montar(metas())
    expect(screen.getByText(/Lo facturado \(Contífico\)/)).toBeTruthy()
  })

  it("con la meta medida con ventas ganadas habla de lo cerrado en el CRM", () => {
    montar(metas({ medido_con: "ventas_ganadas", facturacion_disponible: false }))
    expect(screen.getByText(/Lo cerrado en el CRM/)).toBeTruthy()
    expect(screen.queryByText(/Contífico/)).toBeNull()
  })

  it("sin facturación no avisa que Contífico no respondió", () => {
    montar(metas({ medido_con: "ventas_ganadas", facturacion_disponible: false, cerrado_no_disponible: true }))
    expect(screen.queryByText(/Contífico no respondió/)).toBeNull()
  })

  it("un fallo real de Contífico sigue avisando", () => {
    montar(metas({ cerrado_no_disponible: true }))
    expect(screen.getByText(/Contífico no respondió/)).toBeTruthy()
  })
})
