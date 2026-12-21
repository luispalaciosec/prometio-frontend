import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { FacturasPage } from "@/pages/FacturasPage"
import { useAuthStore } from "@/store/auth-store"
import { apagarModulos, sinConfigurarModulos } from "@/test/modulos"
import type { FacturaContifico } from "@/types/factura"
import type { Perfil } from "@/types/perfil"

const apiFetch = vi.hoisted(() => vi.fn())

const listClientesMedios = vi.hoisted(() => vi.fn())

vi.mock("@/lib/config-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/config-api")>()),
  listClientesMedios,
}))

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiFetch,
}))

function factura(n: number): FacturaContifico {
  return {
    numero: `001-001-${String(n).padStart(9, "0")}`,
    fecha_emision: "2026-11-02",
    cliente: `Cliente ${n}`,
    cliente_ruc: `179000000${n}`,
    resumen_productos: null,
    total: 112,
    subtotal: 100,
    anulado: false,
    url_ride: null,
    url_xml: null,
  }
}

/** Solo los pedidos de la lista, no el resumen ni los clientes de medios. */
const pedidosLista = () =>
  apiFetch.mock.calls.map(([path]) => String(path)).filter((p) => p.startsWith("/facturas?"))

const offsetDe = (path: string) => new URLSearchParams(path.split("?")[1]).get("offset")

describe("FacturasPage: paginación y filtros", () => {
  beforeEach(() => {
    apiFetch.mockReset()
    listClientesMedios.mockReset()
    listClientesMedios.mockResolvedValue([])
    apiFetch.mockImplementation((path: string) => {
      if (path.startsWith("/facturas/resumen")) {
        return new Promise(() => {}) // el resumen no importa aquí: queda cargando
      }
      if (path.startsWith("/facturas?")) {
        return Promise.resolve({
          cuenta_verificada: true,
          truncado: false,
          total: 60,
          resultados: Array.from({ length: 25 }, (_, i) => factura(i + 1)),
        })
      }
      return Promise.resolve([])
    })
  })

  it("pide la lista una sola vez al montar", async () => {
    render(<FacturasPage />)
    await waitFor(() => expect(pedidosLista()).toHaveLength(1))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(pedidosLista()).toHaveLength(1)
    expect(offsetDe(pedidosLista()[0])).toBe("0")
  })

  it("al cambiar el orden desde la página 2 pide una sola vez, ya en la página 1", async () => {
    render(<FacturasPage />)
    await screen.findByText("Cliente 1")

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    await waitFor(() => expect(pedidosLista()).toHaveLength(2))
    expect(offsetDe(pedidosLista()[1])).toBe("25")
    await screen.findByText("Cliente 1")

    fireEvent.click(screen.getByRole("button", { name: /Cliente/ }))
    await waitFor(() => expect(pedidosLista()).toHaveLength(3))
    await new Promise((resolve) => setTimeout(resolve, 50))
    // Antes del arreglo había un cuarto pedido: el efecto ponía offset en 0 y eso lo volvía a disparar.
    expect(pedidosLista()).toHaveLength(3)
    expect(offsetDe(pedidosLista()[2])).toBe("0")
    expect(pedidosLista()[2]).toContain("orden_por=cliente")
  })
})

describe("FacturasPage y la facturación de medios", () => {
  const resumen = {
    cuenta_verificada: true,
    desde: "2026-12-01",
    hasta: "2026-12-31",
    total_facturado: 500,
    facturacion_agencia: 400,
    facturacion_medios: 100,
    cantidad_facturas: 1,
    clientes_medios_configurados: 0,
    por_categoria: [],
  }

  beforeEach(() => {
    apiFetch.mockReset()
    listClientesMedios.mockReset()
    listClientesMedios.mockResolvedValue([])
    apiFetch.mockImplementation((path: string) => {
      if (path.startsWith("/facturas/resumen")) {
        return Promise.resolve(resumen)
      }
      if (path.startsWith("/facturas?")) {
        return Promise.resolve({ cuenta_verificada: true, truncado: false, total: 1, resultados: [factura(1)] })
      }
      return Promise.resolve([])
    })
    useAuthStore.setState({ perfil: { id: "p", equipo: "administrativo" } as Perfil })
  })

  const pedidosMedios = () => listClientesMedios.mock.calls

  it("con Facturación de medios encendida se ve como hoy", async () => {
    sinConfigurarModulos()
    render(<FacturasPage />)
    expect(await screen.findByText("Facturación medios")).toBeTruthy()
    expect(screen.getByText("Facturación agencia")).toBeTruthy()
    expect(screen.getByText("Sin clientes de medios configurados")).toBeTruthy()
    expect(screen.getByRole("button", { name: /Clientes de medios/ })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Marcar medios" })).toBeTruthy()
    expect(pedidosMedios().length).toBeGreaterThan(0)
  })

  it("con Facturación de medios apagada no hay nada de medios y no se pide su lista", async () => {
    apagarModulos("medios")
    render(<FacturasPage />)
    expect(await screen.findByText("Total facturado")).toBeTruthy()
    await screen.findByText("Cliente 1")
    expect(screen.queryByText("Facturación medios")).toBeNull()
    expect(screen.queryByText("Facturación agencia")).toBeNull()
    expect(screen.queryByText("Sin clientes de medios configurados")).toBeNull()
    expect(screen.queryByRole("button", { name: /Clientes de medios/ })).toBeNull()
    expect(screen.queryByRole("button", { name: "Marcar medios" })).toBeNull()
    expect(pedidosMedios()).toHaveLength(0)
  })
})
