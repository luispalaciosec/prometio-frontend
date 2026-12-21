import { render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { DashboardFacturacionResumen } from "@/components/dashboard/DashboardFacturacionResumen"
import { mesActualEcuador } from "@/lib/contrato-recurrente"
import { sinConfigurarModulos } from "@/test/modulos"
import type { ProyeccionMes } from "@/types/contrato-recurrente"

const getFacturasResumen = vi.hoisted(() => vi.fn())

vi.mock("@/lib/api/factura", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/factura")>()),
  getFacturasResumen,
}))

beforeAll(() => {
  window.matchMedia ??= (() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as never
})

const mes = mesActualEcuador()
const proyeccion = [
  {
    periodo: `${mes}-01`,
    piso_contratado: 900,
    por_facturar: 100,
    facturado: 200,
    vence_en_el_mes: 50,
  },
] as unknown as ProyeccionMes[]

function montar(facturacionDisponible?: boolean) {
  render(
    <MemoryRouter>
      <DashboardFacturacionResumen
        pendiente={{ monto: 10, cantidad: 1 }}
        mes={mes}
        onMesChange={() => {}}
        proyeccion={proyeccion}
        {...(facturacionDisponible === undefined ? {} : { facturacionDisponible })}
      />
    </MemoryRouter>,
  )
}

describe("DashboardFacturacionResumen", () => {
  beforeEach(() => {
    sinConfigurarModulos()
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

  it("con facturación disponible pide el resumen del mes y muestra el total facturado", async () => {
    montar()
    expect(await screen.findByText("Total facturado")).toBeTruthy()
    expect(getFacturasResumen).toHaveBeenCalledTimes(1)
  })

  it("sin facturación no pide el resumen y muestra los contratos y lo pendiente", async () => {
    montar(false)
    expect(await screen.findByText("Servicios recurrentes contratados")).toBeTruthy()
    expect(screen.getByText("Pendiente por facturar")).toBeTruthy()
    expect(screen.queryByText("Total facturado")).toBeNull()
    expect(screen.queryByText(/Facturación ·/)).toBeNull()
    await waitFor(() => expect(getFacturasResumen).not.toHaveBeenCalled())
  })
})
