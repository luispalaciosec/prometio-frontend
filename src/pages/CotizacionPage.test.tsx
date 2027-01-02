import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import type { ReactNode } from "react"
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/lib/api-client"
import { getConfiguracionGeneral, listEtapasPipeline } from "@/lib/config-api"
import {
  crearNuevaVersionCotizacion,
  getCotizacion,
  listProveedores,
  listVersionesCotizacion,
} from "@/lib/api/cotizacion"
import { getOportunidad } from "@/lib/api/oportunidad"
import { CotizacionPage } from "@/pages/CotizacionPage"
import { useAuthStore } from "@/store/auth-store"
import type { CotizacionConLineas, CotizacionEstado, CotizacionVersion } from "@/types/cotizacion"

vi.mock("@/components/pipeline/CotizacionConstructor", () => ({
  CotizacionConstructor: ({ volver }: { volver: ReactNode }) => <div data-testid="constructor">{volver}</div>,
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/api/cotizacion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/cotizacion")>()),
  getCotizacion: vi.fn(),
  listProveedores: vi.fn().mockResolvedValue([]),
  listVersionesCotizacion: vi.fn(),
  crearNuevaVersionCotizacion: vi.fn(),
}))
vi.mock("@/lib/api/documento-alcance", () => ({ listDocumentosAlcance: vi.fn().mockResolvedValue([]) }))
vi.mock("@/lib/api/oportunidad", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/oportunidad")>()),
  getOportunidad: vi.fn().mockResolvedValue({
    id: "opp-1",
    nombre: null,
    etapa: "propuesta",
    valor_referencial: 1000,
    valor_cotizado: null,
    categoria_interes_id: null,
    categoria_interes_nombre: null,
    contacto: { id: "c1", nombre_completo: "Contacto Prueba" },
    empresa: { id: "e1", nombre: "Empresa Prueba" },
    ejecutivo: { id: "p1", nombre_completo: "Ejecutiva" },
  }),
}))
vi.mock("@/lib/config-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/config-api")>()),
  listEtapasPipeline: vi.fn().mockResolvedValue([]),
  listServicios: vi.fn().mockResolvedValue([]),
  listCategoriasServicio: vi.fn().mockResolvedValue([]),
  getConfiguracionGeneral: vi.fn().mockResolvedValue(null),
}))

function cotizacion(id: string, estado: CotizacionEstado, version: number): CotizacionConLineas {
  return {
    id,
    numero: `COT-${id}`,
    oportunidad_id: "opp-1",
    estado,
    requiere_aprobacion: false,
    aprobado_por: null,
    tasa_impuesto_pct_aplicada: 15,
    version,
    created_at: "2026-12-01T10:00:00-05:00",
    lineas: [],
    subtotal_cotizacion: 1000,
    total_cotizacion: 1150,
  }
}

function version(id: string, n: number, estado: CotizacionEstado): CotizacionVersion {
  return {
    id,
    numero: `COT-${id}`,
    version: n,
    estado,
    created_at: "2026-12-01T10:00:00-05:00",
    total_cotizacion: 1150,
    subtotal_cotizacion: 1000,
  }
}

function Ubicacion() {
  return <p data-testid="ruta">{useLocation().pathname}</p>
}

function montar(id: string, state?: unknown) {
  render(
    <MemoryRouter initialEntries={[{ pathname: `/cotizaciones/${id}`, state }]}>
      <Routes>
        <Route path="/cotizaciones/:id" element={<CotizacionPage />} />
      </Routes>
      <Ubicacion />
    </MemoryRouter>,
  )
}

it("de una venta a una persona nombra a la persona y no menciona empresa", async () => {
  useAuthStore.setState({ perfil: { id: "p1", equipo: "ventas", rol_ventas: "vendedor" } as never })
  vi.mocked(getCotizacion).mockResolvedValue(cotizacion("1", "enviada", 1))
  vi.mocked(listVersionesCotizacion).mockResolvedValue([])
  const conEmpresa = await getOportunidad("opp-1", {} as never)
  vi.mocked(getOportunidad).mockResolvedValueOnce({ ...conEmpresa, empresa_id: null, empresa: null })
  montar("1")
  expect(await screen.findByRole("link", { name: "Contacto Prueba" })).toBeTruthy()
  expect(screen.queryByText("Empresa")).toBeNull()
  expect(document.body.textContent).not.toMatch(/· ·|null/)
})

it.each([
  ["desde Equipo hoy", { volver: "/equipo-hoy" }, "/equipo-hoy"],
  ["desde otro lado", undefined, undefined],
  ["con otro origen", { volver: "/contactos" }, undefined],
])("la vuelta a Equipo hoy, %s", async (_, state, destino) => {
  useAuthStore.setState({ perfil: { id: "p1", equipo: "ventas", rol_ventas: "supervisor" } as never })
  vi.mocked(listVersionesCotizacion).mockResolvedValue([])
  const href = () => screen.queryAllByRole("link", { name: "Volver a Equipo hoy" })[0]?.getAttribute("href")
  vi.mocked(getCotizacion).mockResolvedValue(cotizacion("1", "preparacion", 1))
  montar("1", state)
  await screen.findByRole("heading", { level: 1, name: "COT-1" })
  expect(href()).toBe(destino)
  // Y junto a las decisiones del documento, que están más abajo.
  expect(screen.getByTestId("constructor").querySelector("a")?.getAttribute("href")).toBe(destino)
  cleanup()
  // También si ya no se puede abrir.
  vi.mocked(getCotizacion).mockRejectedValueOnce(new ApiError(404, "No existe"))
  montar("1", state)
  await screen.findByText("Cotización no encontrada")
  expect(href()).toBe(destino)
})

describe("CotizacionPage: versiones", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAuthStore.setState({
      perfil: {
        id: "p1",
        organizacion_id: "o",
        nombre_completo: "Ejecutiva",
        email: "ejecutiva@ejemplo.ec",
        equipo: "ventas",
        rol_ventas: "vendedor",
        tema_preferido: "light",
        activo: true,
        created_at: "",
      },
    })
  })

  it("en borrador no ofrece «Nueva versión» y avisa que es la única", async () => {
    vi.mocked(getCotizacion).mockResolvedValue(cotizacion("1", "borrador", 1))
    vi.mocked(listVersionesCotizacion).mockResolvedValue([version("1", 1, "borrador")])
    montar("1")
    expect(await screen.findByText(/Es la única versión/)).toBeTruthy()
    // La etapa de la oportunidad puede estar quitada: se nombra con las archivadas.
    expect(listEtapasPipeline).toHaveBeenCalledWith({ archivadas: true })
    expect(screen.queryByRole("button", { name: /Nueva versión/ })).toBeNull()
  })

  it("lista las versiones, marca la actual y enlaza las demás", async () => {
    vi.mocked(getCotizacion).mockResolvedValue(cotizacion("2", "enviada", 2))
    vi.mocked(listVersionesCotizacion).mockResolvedValue([version("1", 1, "rechazada"), version("2", 2, "enviada")])
    montar("2")
    const anterior = await screen.findByRole("link", { name: /Versión 1/ })
    expect(anterior.getAttribute("href")).toBe("/cotizaciones/1")
    const actual = within(screen.getByRole("region", { name: "Versiones" })).getByText(/Versión 2/)
    expect(actual.closest("[aria-current]")?.getAttribute("aria-current")).toBe("page")
    expect(screen.queryByRole("link", { name: /Versión 2/ })).toBeNull()
  })

  it("«Nueva versión» abre la cotización recién creada", async () => {
    vi.mocked(getCotizacion).mockResolvedValue(cotizacion("1", "enviada", 1))
    vi.mocked(listVersionesCotizacion).mockResolvedValue([version("1", 1, "enviada")])
    vi.mocked(crearNuevaVersionCotizacion).mockResolvedValue(cotizacion("9", "borrador", 2))
    montar("1")
    fireEvent.click(await screen.findByRole("button", { name: /Nueva versión/ }))
    await waitFor(() => expect(screen.getByTestId("ruta").textContent).toBe("/cotizaciones/9"))
  })

  it("si el servidor la rechaza (403) muestra su motivo y no navega", async () => {
    vi.mocked(getCotizacion).mockResolvedValue(cotizacion("1", "aprobada", 1))
    vi.mocked(listVersionesCotizacion).mockResolvedValue([version("1", 1, "aprobada")])
    vi.mocked(crearNuevaVersionCotizacion).mockRejectedValue(
      new ApiError(403, "No tienes acceso a esta oportunidad"),
    )
    montar("1")
    fireEvent.click(await screen.findByRole("button", { name: /Nueva versión/ }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No tienes acceso a esta oportunidad"))
    expect(screen.getByTestId("ruta").textContent).toBe("/cotizaciones/1")
  })

  it("si falla la lista de versiones ofrece reintentar", async () => {
    vi.mocked(getCotizacion).mockResolvedValue(cotizacion("1", "enviada", 1))
    vi.mocked(listVersionesCotizacion)
      .mockRejectedValueOnce(new Error("Sin conexión"))
      .mockResolvedValueOnce([version("1", 1, "enviada")])
    montar("1")
    fireEvent.click(await screen.findByRole("button", { name: "Reintentar" }))
    expect(await screen.findByText(/Es la única versión/)).toBeTruthy()
  })
})

describe("CotizacionPage: módulo Proveedores", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAuthStore.setState({
      perfil: { id: "p1", organizacion_id: "o", equipo: "ventas", rol_ventas: "vendedor" } as never,
    })
    vi.mocked(getCotizacion).mockResolvedValue(cotizacion("1", "borrador", 1))
    vi.mocked(listVersionesCotizacion).mockResolvedValue([version("1", 1, "borrador")])
    vi.mocked(listProveedores).mockResolvedValue([])
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(null)
  })

  it("encendido (o sin el campo) pide los proveedores", async () => {
    montar("1")
    await screen.findByText(/Es la única versión/)
    expect(listProveedores).toHaveBeenCalledTimes(1)
  })

  it("apagado no los pide", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({ modulo_proveedores: false } as never)
    montar("1")
    await screen.findByText(/Es la única versión/)
    expect(listProveedores).not.toHaveBeenCalled()
  })

  it("si la lista responde 404, abre igual", async () => {
    vi.mocked(listProveedores).mockRejectedValue(new ApiError(404, "Este módulo no está activo"))
    montar("1")
    expect(await screen.findByText(/Es la única versión/)).toBeTruthy()
  })

  it("si la lista de proveedores falla con otro error, muestra el error", async () => {
    vi.mocked(listProveedores).mockRejectedValue(new ApiError(500, "Error interno del servidor"))
    montar("1")
    expect(await screen.findByText("Error interno del servidor")).toBeTruthy()
    expect(screen.queryByText(/Es la única versión/)).toBeNull()
  })
})
