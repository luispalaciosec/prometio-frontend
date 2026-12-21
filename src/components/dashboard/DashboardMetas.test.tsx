import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { describe, expect, it } from "vitest"

import { DashboardMetas } from "@/components/dashboard/DashboardMetas"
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
    <MemoryRouter>
      <DashboardMetas
        metas={m}
        puedeConfigurar={false}
        soloLoPropio={soloLoPropio}
        onAbrirDetalleMeta={() => {}}
      />
    </MemoryRouter>,
  )
}

describe("DashboardMetas", () => {
  it("sin los campos nuevos se ve como hoy", () => {
    montar(metas())
    expect(screen.queryByText(/Medido con/)).toBeNull()
    expect(screen.getByText("Cerrado")).toBeTruthy()
  })

  it("con la meta medida con facturación no agrega etiqueta", () => {
    montar(metas({ medido_con: "facturacion", facturacion_disponible: true }))
    expect(screen.queryByText(/Medido con/)).toBeNull()
  })

  it("con la meta de la empresa medida con ventas ganadas lo dice", () => {
    montar(metas({ medido_con: "ventas_ganadas", facturacion_disponible: false }))
    expect(screen.getByText("Medido con ventas ganadas")).toBeTruthy()
  })

  it("la meta propia de un vendedor no cambia de etiqueta", () => {
    montar(metas({ medido_con: "ventas_ganadas", facturacion_disponible: true }), true)
    expect(screen.queryByText(/Medido con/)).toBeNull()
  })

  it("sin facturación disponible no habla de que Contífico no respondió", () => {
    montar(
      metas({
        medido_con: "ventas_ganadas",
        facturacion_disponible: false,
        cerrado_no_disponible: true,
        valor_cerrado_total: null,
      }),
    )
    expect(screen.queryByText(/Contífico no respondió/)).toBeNull()
  })

  it("un fallo real de Contífico sigue avisando", () => {
    montar(metas({ cerrado_no_disponible: true, valor_cerrado_total: null, facturacion_disponible: true }))
    expect(screen.getByText(/Contífico no respondió/)).toBeTruthy()
    expect(screen.getByText("No disponible")).toBeTruthy()
  })
})
