import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ContratoLineasEditor } from "@/components/contratos/ContratoLineasEditor"
import { EmpresaAltaDialog } from "@/components/empresas/EmpresaAltaDialog"
import { EmpresaCard } from "@/components/empresas/EmpresaCard"
import { ClientesMediosDialog } from "@/components/facturas/ClientesMediosDialog"
import { CotizacionVersiones } from "@/components/pipeline/CotizacionVersiones"
import { LineaCalculoVivo } from "@/components/pipeline/LineaCalculoVivo"
import { ProveedorCard } from "@/components/proveedores/ProveedorCard"
import { GastoDialog } from "@/components/atribucion/GastoDialog"
import { lineaBorradorVacia } from "@/lib/contrato-lineas-borrador"
import { ejemploCiudades, nombreMoneda } from "@/lib/regional"
import { PRUEBA_COLOMBIA, PRUEBA_PERU, sinRegional, usarRegional } from "@/test/regional"
import type { CotizacionVersion } from "@/types/cotizacion"
import type { Empresa } from "@/types/empresa"
import type { CalculoLinea } from "@/types/linea-cotizacion"
import type { Proveedor } from "@/types/proveedor"

vi.mock("@/lib/config-api", () => ({
  listClientesMedios: vi.fn().mockResolvedValue([]),
  createClienteMedios: vi.fn(),
  deleteClienteMedios: vi.fn(),
}))

const calculo = { precio_venta_base: 100, subtotal_con_comision: 113 } as unknown as CalculoLinea
const versiones = [
  { id: "v1", version: 1, numero: "COT-1", estado: "borrador", created_at: "2026-12-01T10:00:00Z", subtotal_cotizacion: 1500 },
  { id: "v2", version: 2, numero: "COT-2", estado: "borrador", created_at: "2026-12-02T10:00:00Z", subtotal_cotizacion: 1600 },
] as unknown as CotizacionVersion[]
const empresa = { id: "e1", nombre: "Acme", web: null, ruc: null, linkedin_url: null, logo_url: null } as unknown as Empresa
const proveedor = { id: "p1", nombre: "Prov", ruc: null, servicios: [], calificacion: null } as unknown as Proveedor

function pantallas() {
  render(
    <MemoryRouter>
      <LineaCalculoVivo calculo={calculo} cantidad={1} conProveedor />
      <CotizacionVersiones actualId="v2" estado={{ status: "ok", versiones }} onReintentar={() => {}} />
      <ContratoLineasEditor lineas={[lineaBorradorVacia()]} onChange={() => {}} servicios={[]} categorias={[]} />
      <EmpresaCard empresa={empresa} onOpen={() => {}} />
      <ProveedorCard
        proveedor={proveedor}
        servicioFiltro={null}
        onOpen={() => {}}
        onEliminar={() => {}}
        onFiltrarServicio={() => {}}
      />
      <EmpresaAltaDialog open enviando={false} onConfirm={() => {}} onCancel={() => {}} />
    </MemoryRouter>,
  )
}

beforeEach(() => sinRegional())

describe("impuesto e identificación fiscal de la empresa en las pantallas", () => {
  it("con Ecuador los textos de siempre", () => {
    pantallas()
    expect(screen.getByText("Subtotal línea (sin IVA)")).toBeTruthy()
    expect(screen.getByText(/\$1\.600,00 sin IVA/)).toBeTruthy()
    expect(screen.getByText(/Subtotal mensual \(sin IVA\)/)).toBeTruthy()
    expect(screen.getAllByText("Sin RUC")).toHaveLength(2)
    expect(screen.getByLabelText("RUC")).toBeTruthy()
  })

  it("con Perú: IGV y RUC", () => {
    usarRegional(PRUEBA_PERU)
    pantallas()
    expect(screen.getByText("Subtotal línea (sin IGV)")).toBeTruthy()
    expect(screen.getByText(/S\/1,600\.00 sin IGV/)).toBeTruthy()
    expect(screen.getByText(/Subtotal mensual \(sin IGV\)/)).toBeTruthy()
    expect(screen.getAllByText("Sin RUC")).toHaveLength(2)
    expect(screen.getByLabelText("RUC")).toBeTruthy()
    expect(screen.queryByText(/IVA/)).toBeNull()
  })

  it("con Colombia: IVA y NIT, nunca RUC", () => {
    usarRegional(PRUEBA_COLOMBIA)
    pantallas()
    expect(screen.getAllByText("Sin NIT")).toHaveLength(2)
    expect(screen.getByLabelText("NIT")).toBeTruthy()
    expect(screen.queryByText(/RUC/)).toBeNull()
  })

  it("los clientes de medios piden la identificación de la empresa", async () => {
    usarRegional(PRUEBA_COLOMBIA)
    render(<ClientesMediosDialog open onOpenChange={() => {}} />)
    expect(await screen.findByLabelText("NIT")).toBeTruthy()
    expect(screen.getByText(/por NIT\) se suman/)).toBeTruthy()
    expect((screen.getByLabelText("NIT") as HTMLInputElement).placeholder).toBe("")
  })

  it("el gasto de pauta dice la moneda de la empresa", () => {
    usarRegional(PRUEBA_PERU)
    render(<GastoDialog open onOpenChange={() => {}} onGuardado={() => {}} />)
    expect(screen.getByText(/En soles\./)).toBeTruthy()
    expect(screen.getByLabelText("Monto (PEN)")).toBeTruthy()
  })

  it("el gasto de pauta con Ecuador sigue diciendo «En dólares» y «Monto (USD)»", () => {
    render(<GastoDialog open onOpenChange={() => {}} onGuardado={() => {}} />)
    expect(screen.getByText(/En dólares\./)).toBeTruthy()
    expect(screen.getByLabelText("Monto (USD)")).toBeTruthy()
  })
})

describe("nombres de la empresa para frases", () => {
  it("la moneda se nombra, o se usa su código", () => {
    expect(nombreMoneda()).toBe("dólares")
    expect(nombreMoneda(PRUEBA_PERU)).toBe("soles")
    expect(nombreMoneda({ ...PRUEBA_PERU, moneda: "JPY" })).toBe("JPY")
  })

  it("las ciudades de ejemplo son del país de la empresa", () => {
    expect(ejemploCiudades()).toBe("Ej. Quito, Guayaquil…")
    expect(ejemploCiudades(PRUEBA_PERU)).toBe("Ej. Lima, Arequipa…")
    expect(ejemploCiudades({ ...PRUEBA_PERU, pais: "OTRO", pais_nombre: "Japón" })).toBe("Ej. una ciudad de Japón…")
  })
})
