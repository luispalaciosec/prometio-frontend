import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { CotizacionesPage } from "@/pages/CotizacionesPage"
import { useAuthStore } from "@/store/auth-store"
import { OPORTUNIDAD, servidor, SUPERVISOR, VENDEDOR } from "@/test/mover"
import { sinRegional } from "@/test/regional"

const cotizacion = (id: string, estado: string, documentos_alcance: object[] = []) => ({
  id, numero: `COT-${id}`, oportunidad_id: "o1", estado, version: 1, created_at: "2026-01-01T12:00:00Z",
  lineas: [], subtotal_cotizacion: 100, total_cotizacion: 115, documentos_alcance,
})
const TODAS = [
  cotizacion("1", "enviada"),
  cotizacion("2", "preparacion"),
  cotizacion("3", "borrador", [
    { id: "d1", estado: "rechazado", version: 1 },
    { id: "d2", estado: "pendiente_aprobacion", version: 2 },
  ]),
]

let s: ReturnType<typeof servidor>
let sinFiltro: () => { status?: number; json: unknown }
beforeEach(() => {
  sinRegional()
  useAuthStore.setState({ perfil: SUPERVISOR })
  sinFiltro = () => ({ json: TODAS })
  s = servidor({
    "GET /empresas": () => ({ json: [{ id: "e1", nombre: "Acme" }] }),
    "GET /oportunidades": () => ({ json: [OPORTUNIDAD] }),
    "GET /cotizaciones": (_c, busqueda) =>
      busqueda.get("estado") ? { json: TODAS.filter((c) => c.estado === busqueda.get("estado")) } : sinFiltro(),
  })
})
afterEach(() => vi.unstubAllGlobals())

const montar = (ruta = "/cotizaciones") =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <CotizacionesPage />
    </MemoryRouter>,
  )
const bloque = () => screen.findByRole("region", { name: "Esperan tu aprobación" })

it("reúne cotizaciones y documentos, con cliente, número, monto y a dónde ir", async () => {
  montar()
  const filas = within(await bloque()).getAllByRole("listitem")
  expect(filas).toHaveLength(2)
  for (const [i, numero, que] of [[0, "COT-2", /Cotización/], [1, "COT-3", /Documento de alcance/]] as const) {
    expect(filas[i].textContent).toContain(numero)
    expect(filas[i].textContent).toContain("Acme")
    expect(filas[i].textContent).toContain("$100,00")
    expect(filas[i].textContent).toMatch(que)
  }
  const enlaces = within(await bloque()).getAllByRole("link", { name: /^Ver y decidir/ })
  expect(enlaces[0].getAttribute("href")).toMatch(/2/)
  expect(enlaces[1].getAttribute("href")).toMatch(/d2/)
  // Una lectura para la tabla y otra para el bloque; ninguna por fila.
  expect(s.de("GET", "/cotizaciones")).toHaveLength(2)
  expect(s.llamadas.filter((l) => /documentos-alcance/.test(l.ruta))).toHaveLength(0)
})

it("no depende del filtro de la tabla", async () => {
  montar("/cotizaciones?estado=enviada")
  expect(within(await bloque()).getAllByRole("listitem")).toHaveLength(2)
  await waitFor(() => expect(document.querySelectorAll("tbody tr")).toHaveLength(1))
})

it("un vendedor no lo ve ni lo pide", async () => {
  useAuthStore.setState({ perfil: VENDEDOR })
  montar()
  await waitFor(() => expect(document.querySelectorAll("tbody tr")).toHaveLength(3))
  expect(screen.queryByText("Esperan tu aprobación")).toBeNull()
  expect(s.de("GET", "/cotizaciones")).toHaveLength(1)
})

it("sin nada pendiente no aparece", async () => {
  sinFiltro = () => ({ json: [TODAS[0]] })
  montar()
  await waitFor(() => expect(document.querySelectorAll("tbody tr")).toHaveLength(1))
  await act(async () => {})
  expect(screen.queryByText("Esperan tu aprobación")).toBeNull()
})

it("si falla, la tabla sigue, lo dice y se puede reintentar", async () => {
  sinFiltro = () => ({ status: 500, json: {} })
  montar("/cotizaciones?estado=enviada")
  await waitFor(() => expect(document.querySelectorAll("tbody tr")).toHaveLength(1))
  const seccion = await bloque()
  expect(seccion.textContent).toContain("No se pudo cargar lo que espera tu aprobación.")
  sinFiltro = () => ({ json: TODAS })
  fireEvent.click(within(seccion).getByRole("button", { name: "Reintentar" }))
  await waitFor(async () => expect(within(await bloque()).getAllByRole("listitem")).toHaveLength(2))
})
