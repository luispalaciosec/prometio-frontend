import { fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { DashboardPage } from "@/pages/DashboardPage"
import { useAuthStore } from "@/store/auth-store"
import { sinConfigurarModulos } from "@/test/modulos"
import type { DashboardKPIs, MetasComerciales } from "@/types/dashboard"
import type { Perfil } from "@/types/perfil"

const getDashboardKpis = vi.hoisted(() => vi.fn())
const getFacturasResumen = vi.hoisted(() => vi.fn())

vi.mock("@/lib/api/dashboard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/dashboard")>()),
  getDashboardKpis,
}))
vi.mock("@/lib/api/factura", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/factura")>()),
  getFacturasResumen,
}))
vi.mock("@/hooks/use-dashboard-datos", () => ({
  useDashboardDatos: () => ({
    oportunidades: [],
    todasOportunidades: [],
    etapas: [],
    proyeccion: [],
  }),
}))

// Secciones que no tocan los módulos: fuera del montaje.
vi.mock("@/components/dashboard/DashboardCharts", () => ({
  CotizacionesTorta: () => null,
  PipelineBarras: () => null,
}))
vi.mock("@/components/dashboard/DashboardAtencionLeads", () => ({ DashboardAtencionLeads: () => null }))
vi.mock("@/components/dashboard/DashboardCicloVenta", () => ({ DashboardCicloVenta: () => null }))
vi.mock("@/components/dashboard/DashboardRenovaciones", () => ({ DashboardRenovaciones: () => null }))
vi.mock("@/components/dashboard/DashboardCotizacionesSeguimiento", () => ({
  DashboardCotizacionesSeguimiento: () => null,
}))
vi.mock("@/components/dashboard/DashboardRankingVendedores", () => ({
  DashboardRankingVendedores: () => null,
}))

beforeAll(() => {
  window.matchMedia ??= (() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as never
})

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

const kpis = (m: MetasComerciales): DashboardKPIs =>
  ({
    pipeline_por_etapa: [],
    valor_total_en_juego: 0,
    conversion: { ganadas: 0, perdidas: 0, tasa_conversion_pct: null },
    cotizaciones_por_estado: [],
    actividades_por_vendedor: [],
    causas_perdida: [],
    metas: m,
    pendiente_por_facturar: { monto: 0, cantidad: 0 },
  }) as unknown as DashboardKPIs

function montar(m: MetasComerciales, equipo: "administrativo" | "ventas" = "administrativo") {
  getDashboardKpis.mockResolvedValue(kpis(m))
  useAuthStore.setState({
    perfil: { id: "p", equipo, rol_ventas: equipo === "ventas" ? "vendedor" : null } as Perfil,
  })
  render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>,
  )
}

describe("DashboardPage: facturación y meta según los módulos", () => {
  beforeEach(() => {
    sinConfigurarModulos()
    getDashboardKpis.mockReset()
    getFacturasResumen.mockReset()
    getFacturasResumen.mockResolvedValue({
      cuenta_verificada: true,
      desde: "2026-12-01",
      hasta: "2026-12-31",
      total_facturado: 500,
      facturacion_agencia: 400,
      facturacion_medios: 100,
      cantidad_facturas: 1,
      clientes_medios_configurados: 1,
      por_categoria: [],
    })
  })

  it("sin los campos nuevos todo queda como hoy: facturación e historial a la vista, sin etiqueta", async () => {
    montar(metas())
    expect(await screen.findByText("Total facturado")).toBeTruthy()
    expect(screen.getByText("Facturación últimos 12 meses")).toBeTruthy()
    expect(screen.queryByText("Medido con ventas ganadas")).toBeNull()
    expect(getFacturasResumen).toHaveBeenCalled()
  })

  it("con facturación no disponible y meta por ventas ganadas: etiqueta la meta y oculta la facturación", async () => {
    montar(metas({ medido_con: "ventas_ganadas", facturacion_disponible: false }))
    expect(await screen.findByText("Medido con ventas ganadas")).toBeTruthy()
    expect(screen.queryByText("Total facturado")).toBeNull()
    expect(screen.queryByText("Facturación últimos 12 meses")).toBeNull()
    expect(screen.getByText(/Nada contratado para/)).toBeTruthy()
    expect(screen.getByText("Pendiente por facturar")).toBeTruthy()
    expect(getFacturasResumen).not.toHaveBeenCalled()
  })

  it("sin actividades en el rango lo dice sin nombres de columnas", async () => {
    montar(metas())
    await screen.findByText("Total facturado")
    fireEvent.change(document.getElementById("dash-desde")!, { target: { value: "2026-12-01" } })
    fireEvent.change(document.getElementById("dash-hasta")!, { target: { value: "2026-12-31" } })
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }))
    expect(await screen.findByText("No hay actividades programadas ni registradas en esas fechas.")).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/programada_para|reportada_en/)
  })

  it("la meta propia de un vendedor no se reetiqueta", async () => {
    montar(metas({ medido_con: "ventas_ganadas", facturacion_disponible: true }), "ventas")
    expect(await screen.findByText("Meta comercial")).toBeTruthy()
    expect(screen.queryByText("Medido con ventas ganadas")).toBeNull()
  })
})
