import { fireEvent, render, screen } from "@testing-library/react"
import type { ReactElement } from "react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DashboardCotizacionesSeguimiento } from "@/components/dashboard/DashboardCotizacionesSeguimiento"
import { useDashboardDatos } from "@/hooks/use-dashboard-datos"
import { hoyEmpresa } from "@/lib/regional"
import { ActividadesPage } from "@/pages/ActividadesPage"
import { AlertasPage } from "@/pages/AlertasPage"
import { CalendarioPage } from "@/pages/CalendarioPage"
import { OportunidadPage } from "@/pages/OportunidadPage"
import { PipelinePage } from "@/pages/PipelinePage"
import { useAuthStore } from "@/store/auth-store"
import { elegirContacto, rutaContactos } from "@/test/contactos"
import { ETAPAS, OPORTUNIDAD, servidor, SUPERVISOR } from "@/test/mover"
import { sinRegional } from "@/test/regional"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const PERSONAS = Array.from({ length: 1200 }, (_, i) => ({
  id: `c${i + 1}`,
  nombre_completo: `Persona ${String(i + 1).padStart(4, "0")}`,
  empresa_id: null,
}))
// Pasada la fila 1.000: la que antes se quedaba sin nombre.
const LEJANA = { contacto_id: "c1100", contacto_nombre: "Persona 1100" }
const venta = { ...OPORTUNIDAD, nombre: null, ...LEJANA }
const actividad = (id: string, extra: object) => ({
  id, tipo: "llamada", responsable_id: "p1", oportunidad_id: "o1", programada_para: `${hoyEmpresa()}T12:00:00Z`,
  reportada_en: new Date().toISOString(), comentario: null, ...extra,
})

// jsdom no lo trae: el calendario abre en «Día».
window.matchMedia ??= (() => ({ matches: false })) as never

let s: ReturnType<typeof servidor>
let contactos: typeof PERSONAS
let fallan: string[]
/** 500 en las rutas que la prueba nombre. */
const salvo = (ruta: string, json: unknown) => () => (fallan.includes(ruta) ? { status: 500, json: { detail: "Error interno." } } : { json })
beforeEach(() => {
  vi.clearAllMocks()
  sinRegional()
  contactos = PERSONAS
  fallan = []
  useAuthStore.setState({ perfil: SUPERVISOR })
  s = servidor({
    "GET /contactos": (cuerpo, q) => {
      // Ninguna de estas pantallas puede pedir la lista entera.
      expect(Number(q.get("limite"))).toBeGreaterThan(0)
      return rutaContactos(contactos)(cuerpo, q)
    },
    "GET /empresas": () => ({ json: [{ id: "e1", nombre: "Acme" }] }),
    "GET /perfiles": () => ({ json: [SUPERVISOR] }),
    "GET /config/etapas-pipeline": () => ({ json: ETAPAS }),
    "GET /oportunidades": salvo("/oportunidades", [venta]),
    "GET /cotizaciones": () => ({
      json: [{ id: "q1", numero: "COT-1", oportunidad_id: "o1", estado: "enviada", valido_hasta: null, created_at: "2026-01-01T00:00:00Z", subtotal_cotizacion: 100 }],
    }),
    "GET /oportunidades/o1": () => ({ json: venta }),
    "GET /alertas": () => ({
      json: ["c1100", "c-sin-oportunidad"].map((contacto_id, i) => ({
        oportunidad_id: `x${i}`, contacto_id, empresa_id: "e1", cliente_nombre: "Acme", ejecutivo_id: "p-sin-nombre", etapa: "inicio",
        estado_alerta: "alerta", fecha_ultima_actividad: "2026-12-01T10:00:00Z", horas_transcurridas: 50, umbral_alerta_horas: 48,
      })),
    }),
    "GET /actividades": () => ({
      json: [
        actividad("a1", LEJANA),
        actividad("a2", { contacto_id: "c5", contacto_nombre: "Persona 0005" }),
        actividad("a3", { contacto_id: null, contacto_nombre: null }),
      ],
    }),
    "GET /calendario": () => ({
      json: { eventos: [{ tipo: "actividad", id: "a1", fecha: hoyEmpresa(), titulo: "Llamada", actividad_id: "a1", tipo_actividad: "llamada", contacto_nombre: "Persona 1100" }] },
    }),
  })
})
afterEach(() => vi.unstubAllGlobals())

const montar = (vista: ReactElement, path = "/", ruta = "/") =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path={path} element={vista} />
      </Routes>
    </MemoryRouter>,
  )
const pideContactos = () => s.de("GET", "/contactos").length

describe("los nombres llegan con cada fila, sin pedir los contactos", () => {
  it("Pipeline", async () => {
    montar(<PipelinePage />)
    expect((await screen.findAllByText(/Persona 1100/)).length).toBeGreaterThan(0)
    expect(pideContactos()).toBe(0)
  })

  it("ficha de la oportunidad, también al abrir la edición", async () => {
    montar(<OportunidadPage />, "/pipeline/:id", "/pipeline/o1")
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe("Persona 1100")
    fireEvent.click(screen.getAllByRole("button", { name: "Editar" })[0])
    expect(await screen.findByRole("button", { name: "Contacto: Persona 1100" })).toBeTruthy()
    expect(pideContactos()).toBe(0)
  })

  it("Alertas, y nunca un código", async () => {
    montar(<AlertasPage />)
    expect(await screen.findByText("Persona 1100")).toBeTruthy()
    expect(document.body.textContent).not.toContain("c-sin-oportunidad")
    expect(pideContactos()).toBe(0)
  })

  it("Alertas se ven aunque fallen las oportunidades, sin códigos", async () => {
    fallan = ["/oportunidades"]
    montar(<AlertasPage />)
    expect((await screen.findAllByText("Acme")).length).toBe(2)
    expect(document.body.textContent).toContain("Ejecutivo")
    expect(document.body.textContent).not.toMatch(/p-sin-nombre|c-sin-oportunidad/)
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("Dashboard", async () => {
    function Seguimiento() {
      return <DashboardCotizacionesSeguimiento oportunidades={useDashboardDatos().todasOportunidades} />
    }
    montar(<Seguimiento />)
    expect(await screen.findByText("COT-1 · Persona 1100")).toBeTruthy()
    expect(pideContactos()).toBe(0)
  })

  it("Calendario", async () => {
    montar(<CalendarioPage />)
    expect(await screen.findByText(/Persona 1100/)).toBeTruthy()
    expect(pideContactos()).toBe(0)
  })

  it("Actividades, y el filtro busca en el servidor", async () => {
    montar(<ActividadesPage />, "/", "/?tab=todas")
    expect(await screen.findByText("Persona 1100")).toBeTruthy()
    expect(screen.getByText("Persona 0005")).toBeTruthy()
    expect(pideContactos()).toBe(0)
    await elegirContacto("Persona 0005")
    expect(screen.queryByText("Persona 1100")).toBeNull()
    expect(screen.getAllByRole("row")).toHaveLength(2)
    await elegirContacto("Todos")
    expect(screen.getByText("Persona 1100")).toBeTruthy()
  })
})

describe("alta desde el Pipeline", () => {
  const abrir = async () => {
    montar(<PipelinePage />)
    fireEvent.click(await screen.findByRole("button", { name: "Nueva oportunidad" }))
    await screen.findByRole("dialog")
  }

  it("sin ningún contacto dice que primero crees uno", async () => {
    contactos = []
    await abrir()
    expect(screen.getByText(/Primero crea un contacto/)).toBeTruthy()
  })

  it("con contactos no lo dice", async () => {
    await abrir()
    expect(screen.queryByText(/Primero crea un contacto/)).toBeNull()
  })
})
