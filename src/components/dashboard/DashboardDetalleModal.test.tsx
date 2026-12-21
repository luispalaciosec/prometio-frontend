import { render, screen } from "@testing-library/react"
import { createRef } from "react"
import { MemoryRouter } from "react-router-dom"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { DashboardDetalleModal } from "@/components/dashboard/DashboardDetalleModal"
import type { DashboardDetalle, DashboardDetalleMeta } from "@/types/dashboard-detalle"

const apiFetch = vi.hoisted(() => vi.fn())

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiFetch,
}))

beforeAll(() => {
  window.matchMedia ??= (() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as never
})

const meta = (extra: Partial<DashboardDetalleMeta> = {}): DashboardDetalleMeta => ({
  periodo_tipo: "mensual",
  fecha_inicio: "2026-12-01",
  fecha_fin: "2026-12-31",
  meta_total: 10_000,
  valor_cerrado: 4_000,
  faltante: 6_000,
  avance_pct: 40,
  ...extra,
})

const detalle = (m: DashboardDetalleMeta): DashboardDetalle => ({
  tarjeta: "meta",
  titulo: "Meta comercial",
  cantidad: 0,
  valor_total: 0,
  filas: [],
  por_vendedor: [],
  por_etapa: [],
  ganadas: null,
  perdidas: null,
  tasa_conversion_pct: null,
  meta: m,
})

function montar(m: DashboardDetalleMeta, soloLoPropio = false) {
  apiFetch.mockResolvedValue(detalle(m))
  render(
    <MemoryRouter>
      <DashboardDetalleModal
        request={{ tarjeta: "meta", previewValor: "$4.000", previewTitulo: "Cerrado hacia la meta" }}
        onClose={() => {}}
        returnFocusRef={createRef()}
        soloLoPropio={soloLoPropio}
      />
    </MemoryRouter>,
  )
}

describe("DashboardDetalleModal: detalle de la meta", () => {
  beforeEach(() => apiFetch.mockReset())

  it("con la meta medida con facturación se ve como hoy", async () => {
    montar(meta({ fuente_cerrado: "contifico", medido_con: "facturacion", facturacion_disponible: true }))
    expect(await screen.findByText("Facturado (Contífico)")).toBeTruthy()
    expect(screen.queryByText(/Medido con ventas ganadas/)).toBeNull()
  })

  it("con la meta de la empresa medida con ventas ganadas lo dice", async () => {
    montar(meta({ fuente_cerrado: "crm", medido_con: "ventas_ganadas", facturacion_disponible: false }))
    expect(await screen.findByText("Medido con ventas ganadas")).toBeTruthy()
    expect(screen.queryByText(/Facturado \(Contífico\)/)).toBeNull()
  })

  it("la meta propia de un vendedor no cambia de etiqueta", async () => {
    montar(meta({ fuente_cerrado: "crm", medido_con: "ventas_ganadas", facturacion_disponible: true }), true)
    expect(await screen.findByText("Faltante")).toBeTruthy()
    expect(screen.queryByText(/Medido con/)).toBeNull()
  })

  it("sin facturación disponible no dice que Contífico no respondió", async () => {
    montar(
      meta({
        fuente_cerrado: "crm",
        medido_con: "ventas_ganadas",
        facturacion_disponible: false,
        cerrado_no_disponible: true,
      }),
    )
    expect(await screen.findByText("Faltante")).toBeTruthy()
    expect(screen.queryByText(/Contífico no respondió/)).toBeNull()
  })

  it("un fallo real de Contífico sigue avisando", async () => {
    montar(meta({ fuente_cerrado: "contifico", cerrado_no_disponible: true, valor_cerrado: null }))
    expect(await screen.findByText(/Contífico no respondió/)).toBeTruthy()
  })
})
