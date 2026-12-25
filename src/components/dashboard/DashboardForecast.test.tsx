import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { MemoryRouter } from "react-router-dom"

import { DashboardForecast } from "@/components/dashboard/DashboardForecast"
import type { MetasComerciales } from "@/types/dashboard"

vi.mock("@/lib/api/cotizacion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/cotizacion")>()),
  listCotizaciones: vi.fn().mockResolvedValue([]),
}))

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

/** Con datos cargados (sin pipeline ni servicios recurrentes) para ver los montos. */
function montarConDatos(m: MetasComerciales, porFacturar: number, soloLoPropio = false) {
  render(
    <DashboardForecast
      metas={m}
      pendiente={{ monto: porFacturar, cantidad: 1 }}
      oportunidades={[]}
      todasOportunidades={[]}
      etapas={[]}
      proyeccion={[]}
      soloLoPropio={soloLoPropio}
    />,
  )
}

const montoEnKpi = (titulo: string) =>
  screen.getByText(titulo).closest("button")?.textContent ?? ""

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

  describe("sin facturación (ventas ganadas)", () => {
    const sinContifico = (extra: Partial<MetasComerciales> = {}) =>
      metas({ medido_con: "ventas_ganadas", facturacion_disponible: false, valor_cerrado_total: 10_000, ...extra })

    it("no suma lo por facturar: ya está dentro de lo ganado", () => {
      montarConDatos(sinContifico(), 10_000)
      expect(montoEnKpi("Comprometido")).toContain("10.000,00")
      expect(montoEnKpi("Comprometido")).not.toContain("20.000,00")
      expect(montoEnKpi("Forecast")).toContain("10.000,00")
      expect(montoEnKpi("Forecast")).not.toContain("20.000,00")
      expect(screen.getAllByText(/ya incluido en lo cerrado/i).length).toBeGreaterThan(0)
    })

    it("también para un vendedor", () => {
      montarConDatos(sinContifico(), 10_000, true)
      expect(montoEnKpi("Comprometido")).not.toContain("20.000,00")
    })

    it("la frase de la sección no promete sumar lo aceptado ni los servicios recurrentes", () => {
      montarConDatos(sinContifico(), 10_000)
      expect(screen.queryByText(/lo aceptado sin factura/)).toBeNull()
    })
  })

  describe("con facturación", () => {
    it.each([[undefined], [true]])("suma todo como hoy (facturacion_disponible=%s)", (valor) => {
      montarConDatos(metas({ facturacion_disponible: valor, valor_cerrado_total: 10_000 }), 10_000)
      expect(montoEnKpi("Comprometido")).toContain("20.000,00")
      expect(montoEnKpi("Forecast")).toContain("20.000,00")
    })

    it("un vendedor en Geeks (sin el campo) suma como hoy", () => {
      montarConDatos(metas({ valor_cerrado_total: 10_000 }), 10_000, true)
      expect(montoEnKpi("Comprometido")).toContain("20.000,00")
    })
  })
})

describe("DashboardForecast: etapas sin cargar", () => {
  it("en el detalle muestra «—», no «Sin etapa»", async () => {
    render(
      <MemoryRouter>
        <DashboardForecast
          metas={metas()}
          pendiente={{ monto: 0, cantidad: 0 }}
          oportunidades={[
            { id: "o1", nombre: "Deal", etapa: "demo", activo: true, valor_referencial: 100, valor_cotizado: null, probabilidad_cierre: 50 } as never,
          ]}
          todasOportunidades={[]}
          etapas={[]}
          proyeccion={[]}
          soloLoPropio={false}
        />
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByText("Forecast").closest("button")!)
    expect(await screen.findByRole("cell", { name: "—" })).toBeTruthy()
    expect(screen.queryByText("Sin etapa")).toBeNull()
  })
})
