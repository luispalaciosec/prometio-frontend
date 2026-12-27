import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import type { ReactElement } from "react"
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DashboardCicloVenta } from "@/components/dashboard/DashboardCicloVenta"
import { DashboardCotizacionesSeguimiento } from "@/components/dashboard/DashboardCotizacionesSeguimiento"
import { DashboardDetalleTabla } from "@/components/dashboard/DashboardDetalleTabla"
import { DashboardForecastDetalle } from "@/components/dashboard/DashboardForecastDetalle"
import { DashboardRenovaciones } from "@/components/dashboard/DashboardRenovaciones"
import { ExportarBoton } from "@/components/exportar/ExportarBoton"
import { DuplicarCotizacionDialog } from "@/components/pipeline/DuplicarCotizacionDialog"
import { PlantillaCotizacionDialog } from "@/components/pipeline/PlantillaCotizacionDialog"
import { TvActividadReciente } from "@/components/tv/TvActividadReciente"
import { listOportunidadesLookup } from "@/lib/api/oportunidad"
import { hoyEmpresa } from "@/lib/regional"
import { resumenDetalle } from "@/lib/timeline-detalle"
import { AlertasPage } from "@/pages/AlertasPage"
import { ContratosPage } from "@/pages/ContratosPage"
import { CotizacionesPage } from "@/pages/CotizacionesPage"
import { RenovacionesPage } from "@/pages/RenovacionesPage"
import { useAuthStore } from "@/store/auth-store"
import { ETAPAS, OPORTUNIDAD, servidor, SUPERVISOR } from "@/test/mover"
import { sinRegional } from "@/test/regional"
import type { DashboardDetalleFila } from "@/types/dashboard-detalle"
import type { Oportunidad } from "@/types/oportunidad"
import type { TimelineEvento } from "@/types/timeline"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

/** Una venta a una persona y una a una empresa, con y sin nombre propio. */
const venta = (id: string, nombre: string | null, contacto_id: string, empresa_id: string | null) =>
  ({
    ...OPORTUNIDAD, id, nombre, contacto_id, contacto_nombre: contacto_id === "c1" ? "Ana Ruiz" : "Marta Vera", empresa_id, etapa: "cierre_ganado",
    fecha_cierre: `${hoyEmpresa()}T12:00:00Z`, valor_cotizado: 100,
  }) as unknown as Oportunidad
const VENTAS = [
  venta("p1", null, "c1", null),
  venta("p2", "Ortodoncia", "c1", null),
  venta("m1", null, "c2", "e1"),
  venta("m2", "Rediseño", "c2", "e1"),
]
const cotizacion = (id: string, oportunidad_id: string) => ({
  id, numero: `COT-${id}`, oportunidad_id, estado: "enviada", version: 1, created_at: "2026-01-01T12:00:00Z",
  valido_hasta: null, lineas: [], subtotal_cotizacion: 100, total_cotizacion: 115,
  documentos_alcance: [{ id: `d-${id}`, estado: "pendiente_aprobacion", version: 1 }],
})
const COTIZACIONES = VENTAS.map((v) => cotizacion(v.id, v.id))
const contrato = (id: string, empresa_id: string | null, empresa_nombre: string, contacto_nombre: string) => ({
  id, contrato_id: id, nombre: `Plan ${id}`, empresa_id, empresa_nombre, contacto_nombre, fecha_fin: "2027-01-10",
  vigencia: "vigente", activo: true, dias_para_vencer: 15, monto_mensual_total: 50,
})
const CONTRATOS = [contrato("k1", null, "Ana Ruiz", "Ana Ruiz"), contrato("k2", "e1", "Acme", "Marta Vera")]
const alerta = (oportunidad_id: string, contacto_id: string, empresa_id: string | null, cliente_nombre?: string) => ({
  oportunidad_id, contacto_id, empresa_id, cliente_nombre, ejecutivo_id: "p1", etapa: "inicio", estado_alerta: "alerta",
  fecha_ultima_actividad: "2026-12-01T10:00:00Z", horas_transcurridas: 50, umbral_alerta_horas: 48,
})

function montar(vista: ReactElement) {
  return render(
    <MemoryRouter>
      <Routes>
        <Route element={<Outlet context={{ version: 0 }} />}>
          <Route path="/" element={vista} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}
const veces = (dentro: HTMLElement, nombre: string) => dentro.textContent!.split(nombre).length - 1
const fila = (texto: string) => screen.getByText(texto).closest<HTMLElement>("tr, li")!

let s: ReturnType<typeof servidor>
beforeEach(async () => {
  sinRegional()
  useAuthStore.setState({ perfil: SUPERVISOR })
  s = servidor({
    "GET /empresas": () => ({ json: [{ id: "e1", nombre: "Acme" }] }),
    "GET /oportunidades": () => ({ json: VENTAS }),
    "GET /cotizaciones": () => ({ json: COTIZACIONES }),
    "GET /contratos-recurrentes": () => ({ json: CONTRATOS }),
    "GET /contratos-recurrentes/renovaciones": () => ({ json: CONTRATOS }),
    "GET /config/etapas-pipeline": () => ({ json: ETAPAS }),
    "GET /alertas": () => ({
      json: [alerta("p1", "c1", null, "Ana Ruiz"), alerta("m1", "c2", "e1", "Acme"), alerta("m2", "c2", "e1"),
        // Nombres que el servidor sabe y las etiquetas de la pantalla todavía no.
        alerta("p3", "c9", null, "Luz Mora"), alerta("m3", "c2", "e9", "Beta")],
    }),
  })
  await listOportunidadesLookup()
})
afterEach(() => vi.unstubAllGlobals())

describe("listas con ventas a personas y a empresas", () => {
  it("Cotizaciones y sus documentos pendientes", async () => {
    montar(<CotizacionesPage />)
    // Las dos listas se cargan por separado: hay que esperar a las dos.
    const filas = await waitFor(() => {
      const todas = Array.from(document.querySelectorAll<HTMLElement>("tbody tr, li"))
      expect(todas).toHaveLength(8)
      return todas
    })
    for (const row of filas) {
      const persona = /COT-p/.test(row.textContent!)
      expect(veces(row, "Ana Ruiz")).toBe(persona ? 1 : 0)
      expect(veces(row, "Marta Vera")).toBe(persona ? 0 : 1)
      expect(veces(row, "Acme")).toBe(persona ? 0 : 1)
      expect(row.textContent).not.toMatch(/—|null/)
    }
  })

  it("Contratos dice el cliente y no lo repite como contacto", async () => {
    montar(<ContratosPage />)
    await screen.findByText("Plan k1")
    expect(veces(fila("Plan k1"), "Ana Ruiz")).toBe(1)
    expect(fila("Plan k2").textContent).toMatch(/Acme.*Marta Vera/)
  })

  it.each([
    ["Renovaciones", <RenovacionesPage key="r" />],
    ["Renovaciones del dashboard", <DashboardRenovaciones key="d" />],
  ])("%s", async (_, vista) => {
    montar(vista)
    expect((await screen.findByText("Plan k1")).parentElement!.textContent).toContain("Ana Ruiz")
    expect(screen.getByText("Plan k2").parentElement!.textContent).toContain("Acme")
  })

  it("Alertas: buscar no falla y la persona va una sola vez", async () => {
    montar(<AlertasPage />)
    await screen.findByText("Ana Ruiz")
    const celdas = (i: number) => within(screen.getAllByRole("row")[i]).getAllByRole("cell").map((c) => c.textContent)
    expect(celdas(1).slice(2, 4)).toEqual(["—", "Ana Ruiz"])
    expect(celdas(2).slice(2, 4)).toEqual(["Marta Vera", "Acme"])
    // Un servidor anterior no manda el nombre del cliente.
    expect(celdas(3).slice(2, 4)).toEqual(["Marta Vera", "Acme"])
    expect(celdas(4).slice(2, 4)).toEqual(["—", "Luz Mora"])
    expect(celdas(5).slice(2, 4)).toEqual(["Marta Vera", "Beta"])
    fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: "zzz" } })
    expect(screen.getByText("Nada coincide")).toBeTruthy()
    fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: "ana" } })
    expect(screen.getAllByRole("row")).toHaveLength(2)
  })

  it("el detalle del dashboard no repite el nombre, y ordena con vacíos", () => {
    const de = (id: string, nombre: string | null, empresa: string | null, contacto: string | null) =>
      ({ oportunidad_id: id, nombre, empresa, contacto, ejecutivo: null, etapa_nombre: "Demo", valor: 1 }) as DashboardDetalleFila
    montar(
      <DashboardDetalleTabla
        filas={[
          de("p2", "Ortodoncia", "Ana Ruiz", "Ana Ruiz"),
          de("p1", null, "Ana Ruiz", "Ana Ruiz"),
          de("m2", "Rediseño", "Acme", "Marta Vera"),
          de("m1", null, "Acme", "Marta Vera"),
          de("x", null, null, null),
        ]}
      />,
    )
    fireEvent.click(screen.getByRole("button", { name: "Empresa" }))
    const filas = screen.getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell").slice(0, 2).map((c) => c.textContent))
    expect(filas).toEqual([
      ["—", "—"],
      ["Acme", "Marta Vera"],
      ["Ana Ruiz", "—"],
      ["OrtodonciaAna Ruiz", "—"],
      ["RediseñoMarta Vera · Acme", "—"],
    ])
  })

  function comprobarVentas(dentro: HTMLElement) {
    const enlace = (id: string) => dentro.querySelector<HTMLElement>(`a[href="/pipeline/${id}"]`)!.textContent
    expect(enlace("p1")).toBe("Ana Ruiz")
    expect(enlace("p2")).toBe("OrtodonciaAna Ruiz")
    expect(enlace("m1")).toBe("Marta VeraAcme")
    expect(enlace("m2")).toBe("RediseñoAcme")
  }

  it("Ciclo de venta", async () => {
    montar(<DashboardCicloVenta oportunidades={VENTAS} />)
    fireEvent.click(screen.getByRole("button", { name: "Ver ventas ganadas con su ciclo" }))
    comprobarVentas(await screen.findByRole("dialog"))
  })

  it("Forecast: pipeline y por facturar", async () => {
    montar(
      <DashboardForecastDetalle
        open
        onClose={() => {}}
        montos={{ cerrado: 0, porFacturar: 0, fees: 0, pipeline: 0, meta: 0 }}
        soloLoPropio
        fechaFin="2026-12-31"
        pipeline={VENTAS.map((oportunidad) => ({ oportunidad, valor: 1, probabilidad: 1, ponderado: 1 })) as never}
        etapas={ETAPAS}
        fees={[]}
        oportunidades={VENTAS}
      />,
    )
    comprobarVentas(await screen.findByRole("dialog"))
    fireEvent.mouseDown(await screen.findByRole("tab", { name: "Por facturar (4)" }), { button: 0 })
    await screen.findByText("COT-p1")
    expect(within(fila("COT-p1")).getAllByRole("cell")[1].textContent).toBe("Ana Ruiz")
    expect(within(fila("COT-m1")).getAllByRole("cell")[1].textContent).toBe("Marta VeraAcme")
  })

  it("Cotizaciones a seguir", async () => {
    montar(<DashboardCotizacionesSeguimiento oportunidades={VENTAS} />)
    const persona = (await screen.findByText("COT-p1 · Ana Ruiz")).closest("li")!
    expect(veces(persona, "Ana Ruiz")).toBe(1)
    expect(persona.textContent).not.toContain("—")
    expect(screen.getByText("COT-m1 · Marta Vera").closest("li")!.textContent).toContain("Acme")
  })

  it("Duplicar cotización: cada destino nombra al cliente una vez", async () => {
    montar(<DuplicarCotizacionDialog open enviando={false} onConfirm={() => {}} onCancel={() => {}} />)
    // La primera es la de `beforeEach`.
    await waitFor(() => expect(s.de("GET", "/oportunidades")).toHaveLength(2))
    await act(async () => {})
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" })
    expect((await screen.findAllByRole("option")).map((o) => o.textContent)).toEqual([
      "Ana Ruiz", "Ortodoncia · Ana Ruiz", "Marta Vera · Acme", "Rediseño · Marta Vera · Acme",
    ])
  })

  it("Plantillas: sin nombre de cliente no dice «Sin empresa»", async () => {
    const plantilla = (id: string, empresa_nombre: string | null) => ({
      id, numero: id, empresa_nombre, oportunidad_nombre: null, servicios: [], servicios_total: 0,
      subtotal_sin_iva: 1, fecha: "2026-12-01",
    })
    servidor({ "GET /cotizaciones/plantillas": () => ({ json: [plantilla("A", "Ana Ruiz"), plantilla("B", null)] }) })
    montar(<PlantillaCotizacionDialog open enviando={false} onConfirm={() => {}} onCancel={() => {}} />)
    expect((await screen.findByRole("option", { name: /^A/ })).textContent).toContain("A · Ana Ruiz")
    expect(screen.queryByText(/Sin empresa/)).toBeNull()
  })

  it("Exportar: el filtro de oportunidad nombra a la persona", async () => {
    const uuid = (nombre: string, titulo: string) => ({ nombre, titulo, tipo: "uuid" })
    const entidad = {
      titulo: "Cotizaciones", columnas: [], agrupables: [], sumables: [],
      filtros: [uuid("empresa_id", "Empresa"), uuid("oportunidad_id", "Oportunidad")],
    }
    servidor({
      "GET /contactos": () => ({ json: [{ id: "c1", nombre_completo: "Ana Ruiz" }] }),
      "GET /empresas": () => ({ json: [{ id: "e1", nombre: "Acme" }] }),
      "GET /oportunidades": () => ({ json: VENTAS }),
      "GET /exportar/opciones": () => ({
        json: { entidades: { cotizaciones: entidad }, limites: { xlsx: 1, pdf: 1 }, filas_vista_previa: 1 },
      }),
      "GET /exportar/cotizaciones": () => ({ status: 500, json: { detail: "x" } }),
    })
    montar(<ExportarBoton recurso="cotizaciones" filtrosIniciales={{}} />)
    fireEvent.click(screen.getByRole("button", { name: "Exportar" }))
    const campo = await screen.findByRole("combobox", { name: "Oportunidad" })
    await waitFor(() => expect((campo as HTMLInputElement).disabled).toBe(false))
    fireEvent.focus(campo)
    expect((await screen.findAllByRole("option")).map((o) => o.textContent)).toEqual([
      "Acme", "Ana Ruiz", "Ortodoncia · Ana Ruiz", "Rediseño · Acme",
    ])
  })
})

describe("historial de una venta a una persona", () => {
  const evento = (detalle: Record<string, unknown>) =>
    ({
      id: JSON.stringify(detalle), tipo_evento: "oportunidad_cierre_ganado", detalle, perfil_nombre: "Vendedora",
      created_at: "2026-12-01T10:00:00Z",
    }) as unknown as TimelineEvento

  it("el resumen nombra a la persona, y sin nombre no falla", () => {
    expect(resumenDetalle(evento({ contacto_nombre: "Ana Ruiz" }))).toBe("Ana Ruiz")
    expect(resumenDetalle(evento({ empresa_nombre: null }))).toBeNull()
  })

  it("la TV también", () => {
    montar(<TvActividadReciente eventos={[evento({ contacto_nombre: "Ana Ruiz" }), evento({})]} />)
    expect(screen.getByText("Ana Ruiz")).toBeTruthy()
    expect(screen.getAllByRole("listitem")).toHaveLength(2)
  })
})
