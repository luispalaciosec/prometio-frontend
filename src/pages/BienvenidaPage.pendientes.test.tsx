import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { formatDateTime } from "@/lib/datetime-local"
import { BienvenidaPage } from "@/pages/BienvenidaPage"
import { useAuthStore } from "@/store/auth-store"
import { enEspera, servidor, SUPERVISOR, VENDEDOR } from "@/test/mover"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock("@/components/bienvenida/SugerenciasCard", () => ({ SugerenciasCard: () => <p>Sugerencias</p> }))

const INICIO = {
  generado_en: "2026-03-10", dias_ventana: 7, actividades_proximas: [], cotizaciones_por_vencer: [], alertas: [],
  metas: { meta_total: null, valor_cerrado_total: null, avance_total_pct: null },
}
const vencida = (i: number, extra: object = {}) => ({
  id: `a${i}`, tipo: "llamada", contacto_id: `c${i}`, contacto_nombre: `Persona ${i}`, oportunidad_id: null,
  responsable_id: "p1", programada_para: `2026-03-0${i}T15:00:00Z`, reportada_en: null, ...extra,
})
const filas = (n: number) => Array.from({ length: n }, (_, i) => vencida(9 - i))

function montar(vencidas?: object, inicio = () => ({ status: 200, json: { ...INICIO, actividades_vencidas: vencidas } })) {
  servidor({ "GET /inicio": inicio })
  return render(<MemoryRouter><BienvenidaPage /></MemoryRouter>)
}
const bloque = async () => within(await screen.findByRole("region", { name: "Te quedó pendiente" }))

beforeEach(() => useAuthStore.setState({ perfil: VENDEDOR }))
afterEach(() => vi.unstubAllGlobals())

describe("«Te quedó pendiente»", () => {
  it("es lo primero, con quién, qué y cuándo tocaba, hasta 5", async () => {
    montar({ total: 43, filas: filas(8) })
    const b = await bloque()
    const items = b.getAllByRole("listitem")
    expect(items).toHaveLength(5)
    expect(items[0].textContent).toContain("Persona 9")
    expect(items[0].textContent).toContain("Llamada")
    expect(items[0].textContent).toContain(`Tocaba: ${formatDateTime("2026-03-09T15:00:00Z")}`)
    expect(b.getByRole("link", { name: "Ver todo lo pendiente" }).getAttribute("href")).toBe("/agenda/actividades")
    const titulo = b.getByRole("heading", { level: 2 })
    expect(titulo.compareDocumentPosition(screen.getByText("Actividades próximas"))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })

  it("lleva a la venta; sin venta, al contacto", async () => {
    montar({ total: 2, filas: [vencida(2, { oportunidad_id: "o1" }), vencida(1)] })
    const b = await bloque()
    expect(b.getByRole("link", { name: /Persona 2/ }).getAttribute("href")).toBe("/pipeline/o1")
    expect(b.getByRole("link", { name: /Persona 1/ }).getAttribute("href")).toBe("/contactos/c1")
  })

  // El total no cuenta los clientes nuevos, que en Actividades sí salen: aquí no se promete un número.
  it("el enlace no lleva número y abre lo propio, también para quien dirige", async () => {
    useAuthStore.setState({ perfil: SUPERVISOR })
    montar({ total: 6, filas: filas(6) })
    const enlace = (await bloque()).getByRole("link", { name: "Ver todo lo pendiente" })
    expect(enlace.getAttribute("href")).toBe("/agenda/actividades")
  })

  it.each([
    ["sin vencidas", { total: 0, filas: [] }],
    ["con un servidor que aún no manda el dato", undefined],
  ])("%s no aparece, y lo demás sí", async (_, vencidas) => {
    montar(vencidas)
    expect(await screen.findByText("Actividades próximas")).toBeTruthy()
    expect(screen.queryByText("Te quedó pendiente")).toBeNull()
  })

  it("si falla, se puede intentar de nuevo", async () => {
    let caida = true
    montar(undefined, () => (caida ? { status: 500, json: {} as never } : { status: 200, json: INICIO as never }))
    await screen.findByText("No pudimos cargar tu día")
    caida = false
    fireEvent.click(screen.getByRole("button", { name: "Intentar de nuevo" }))
    expect(await screen.findByText("Actividades próximas")).toBeTruthy()
    expect(screen.queryByText("No pudimos cargar tu día")).toBeNull()
    expect(document.activeElement?.tagName).toBe("H1")
  })

  it("mientras carga no se anuncia nada; si falla, lo demás sigue", async () => {
    const espera = enEspera()
    montar(undefined, () => espera.respuesta as never)
    expect(screen.queryByText("Te quedó pendiente")).toBeNull()
    await espera.llega({ status: 500, json: {} })
    await waitFor(() => expect(screen.getByText("No pudimos cargar tu día")).toBeTruthy())
    expect(screen.getByText("Clientes nuevos")).toBeTruthy()
    expect(screen.getByText("Sugerencias")).toBeTruthy()
  })
})

it.each([
  ["quien dirige, con el equipo, que es lo que cuenta", SUPERVISOR, "/agenda/actividades?responsable=equipo"],
  ["un vendedor, con lo suyo", VENDEDOR, "/agenda/actividades"],
])("«Actividades próximas» abre para %s", async (_, perfil, destino) => {
  useAuthStore.setState({ perfil })
  montar()
  expect((await screen.findByText("Actividades próximas")).closest("a")!.getAttribute("href")).toBe(destino)
})
