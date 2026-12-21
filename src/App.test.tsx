import { act, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AppRoutes } from "@/App"
import { ThemeProvider } from "@/components/theme-provider"
import { reiniciarModulos } from "@/lib/modulos-store"
import { esperarConfiguracion } from "@/test/modulos"
import { useAuthStore } from "@/store/auth-store"
import type { Perfil } from "@/types/perfil"

const apiFetch = vi.hoisted(() => vi.fn())

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiFetch,
}))

// Las pantallas de cada módulo se reemplazan por un marcador: aquí solo importa quién llega a ellas.
vi.mock("@/pages/HomePage", () => ({ HomePage: () => <p>pagina inicio</p> }))
vi.mock("@/pages/SeoPage", () => ({ SeoPage: () => <p>pagina seo</p> }))
vi.mock("@/pages/AtribucionPage", () => ({ AtribucionPage: () => <p>pagina atribucion</p> }))
vi.mock("@/pages/SaludPage", () => ({ SaludPage: () => <p>pagina salud</p> }))
vi.mock("@/pages/FacturasPage", () => ({ FacturasPage: () => <p>pagina facturas</p> }))
vi.mock("@/pages/TvPanelPage", () => ({ TvPanelPage: () => <p>pagina tv</p> }))
vi.mock("@/pages/ContificoProductosPage", () => ({ ContificoProductosPage: () => <p>pagina productos</p> }))
vi.mock("@/pages/LinkedInCriteriosPage", () => ({ LinkedInCriteriosPage: () => <p>pagina criterios</p> }))
vi.mock("@/pages/ProspeccionLinkedInPage", () => ({ ProspeccionLinkedInPage: () => <p>pagina linkedin</p> }))
vi.mock("@/pages/ProspeccionLinkedInRendimientoPage", () => ({
  ProspeccionLinkedInRendimientoPage: () => <p>pagina rendimiento</p>,
}))

const admin = {
  id: "p1",
  equipo: "administrativo",
  nombre_completo: "Ana",
  email: "a@x.com",
  rol_ventas: null,
} as Perfil

async function ir(ruta: string, config: Record<string, unknown>) {
  apiFetch.mockImplementation((path: string) => Promise.resolve(path === "/config/general" ? config : []))
  useAuthStore.setState({
    session: { user: { id: "p1" } } as never,
    user: { id: "p1" } as never,
    perfil: admin,
    loading: false,
  })
  render(
    <ThemeProvider defaultTheme="light" storageKey="test-theme">
      <MemoryRouter initialEntries={[ruta]}>
        <AppRoutes />
      </MemoryRouter>
    </ThemeProvider>,
  )
}

const RUTAS: [string, string, string][] = [
  ["seo", "/seo", "pagina seo"],
  ["atribucion", "/atribucion", "pagina atribucion"],
  ["salud", "/salud", "pagina salud"],
  ["contifico", "/facturas", "pagina facturas"],
  ["contifico", "/configuracion/contifico-productos", "pagina productos"],
  ["tv", "/tv", "pagina tv"],
  ["linkedin", "/prospeccion-linkedin", "pagina linkedin"],
  ["linkedin", "/prospeccion-linkedin/rendimiento", "pagina rendimiento"],
  ["linkedin", "/prospeccion-linkedin/configuracion", "pagina criterios"],
  ["linkedin", "/configuracion/linkedin-criterios", "pagina criterios"],
]

describe("rutas de los módulos", () => {
  beforeEach(() => {
    apiFetch.mockReset()
    reiniciarModulos()
  })

  it.each(RUTAS)("sin campos de módulo en la configuración (%s) %s se ve como hoy", async (_clave, ruta, marcador) => {
    await ir(ruta, {})
    expect(await screen.findByText(marcador)).toBeTruthy()
    await esperarConfiguracion()
    expect(screen.getByText(marcador)).toBeTruthy()
  })

  it.each(RUTAS)("con %s apagado, %s vuelve al inicio", async (clave, ruta, marcador) => {
    await ir(ruta, { [`modulo_${clave}`]: false })
    expect(await screen.findByText("pagina inicio")).toBeTruthy()
    expect(screen.queryByText(marcador)).toBeNull()
  })

  it("con todo apagado la Configuración sigue disponible", async () => {
    await ir("/configuracion/modulos", {
      modulo_seo: false,
      modulo_atribucion: false,
      modulo_medicion_ads: false,
      modulo_linkedin: false,
      modulo_tv: false,
      modulo_medios: false,
      modulo_contifico: false,
      modulo_salud: false,
    })
    expect(await screen.findByRole("heading", { name: "Módulos" })).toBeTruthy()
  })
})

describe("/tv y la sesión (kiosco)", () => {
  const configCalls = () => apiFetch.mock.calls.filter(([path]) => path === "/config/general")
  const montarTv = () =>
    render(
      <ThemeProvider defaultTheme="light" storageKey="test-theme">
        <MemoryRouter initialEntries={["/tv"]}>
          <AppRoutes />
        </MemoryRouter>
      </ThemeProvider>,
    )

  beforeEach(() => {
    apiFetch.mockReset()
    apiFetch.mockImplementation((path: string) =>
      Promise.resolve(path === "/config/general" ? { modulo_tv: false } : []),
    )
    reiniciarModulos()
  })

  it("al recargar, no lee los módulos mientras la sesión carga y luego redirige si tv está apagado", async () => {
    useAuthStore.setState({ session: null, user: null, perfil: null, loading: true })
    montarTv()
    await esperarConfiguracion()
    expect(configCalls()).toHaveLength(0)

    await act(async () => {
      useAuthStore.setState({
        session: { user: { id: "p1" } } as never,
        user: { id: "p1" } as never,
        perfil: admin,
        loading: false,
      })
    })
    expect(await screen.findByText("pagina inicio")).toBeTruthy()
    expect(screen.queryByText("pagina tv")).toBeNull()
  })

  it("sin sesión va al login sin leer los módulos; tras entrar los lee con sesión", async () => {
    useAuthStore.setState({ session: null, user: null, perfil: null, loading: false })
    montarTv()
    await esperarConfiguracion()
    expect(configCalls()).toHaveLength(0)

    await act(async () => {
      useAuthStore.setState({
        session: { user: { id: "p1" } } as never,
        user: { id: "p1" } as never,
        perfil: admin,
      })
    })
    await esperarConfiguracion()
    expect(configCalls().length).toBeGreaterThan(0)
    expect(screen.queryByText("pagina tv")).toBeNull()
  })
})
