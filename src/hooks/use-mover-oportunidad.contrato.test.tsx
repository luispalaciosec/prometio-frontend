import { act, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  COTIZACION_GANADA,
  elegirEtapa,
  enEspera,
  escribir,
  falta,
  montarMover,
  onMovida,
  OPORTUNIDAD,
  OTRA,
  pulsar,
  requisitos,
  servidor,
  VENDEDOR,
} from "@/test/mover"
import { sinRegional } from "@/test/regional"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const TITULO = "Crear el contrato de la venta"
const GANADA = { ...OPORTUNIDAD, etapa: "cierre_ganado", contrato_pendiente: true }
const ganar = () => ({ json: GANADA })
const dialogo = () => screen.findByRole("dialog", { name: TITULO })
const valor = (campo: string) => (screen.getByLabelText(campo) as HTMLInputElement).value

function llenarFechas() {
  escribir("Inicio", "2027-01-01")
  escribir("Fin", "2027-12-31")
}

beforeEach(() => {
  vi.clearAllMocks()
  sinRegional()
})
afterEach(() => vi.unstubAllGlobals())

describe("al ganar con un contrato pendiente", () => {
  it("abre el contrato relleno con la cotización aprobada: solo lo recurrente, sin impuesto", async () => {
    servidor({
      "PATCH /oportunidades/o1": ganar,
      "GET /empresas": () => ({ json: [{ id: "e1", nombre: "Empresa de prueba" }] }),
      "GET /contactos": () => ({ json: [{ id: "c1", nombre_completo: "Contacto de prueba" }] }),
      "GET /cotizaciones": () => ({
        json: [
          { ...COTIZACION_GANADA, id: "q0", estado: "rechazada", created_at: "2026-03-01T00:00:00Z" },
          { ...COTIZACION_GANADA, id: "q9", contrato_recurrente_id: "k", created_at: "2026-04-01T00:00:00Z" },
          COTIZACION_GANADA,
        ],
      }),
    })
    montarMover()
    await elegirEtapa("Cliente")
    const abierto = await dialogo()
    expect(within(abierto).getByText("Empresa de prueba")).toBeTruthy()
    expect(screen.getByRole("combobox", { name: "Contacto" }).textContent).toBe("Contacto de prueba")
    expect(screen.getByRole("combobox", { name: "Oportunidad" }).textContent).toBe("Venta de prueba")
    expect(valor("Nombre del contrato")).toBe("Venta de prueba")
    expect(screen.getAllByLabelText("Descripción")).toHaveLength(1)
    expect(valor("Descripción")).toBe("Soporte de prueba")
    expect(valor("Subtotal mensual")).toBe("301")
  })

  it("sin cotización aprobada usa los servicios de la venta y deja el monto vacío", async () => {
    servidor({ "PATCH /oportunidades/o1": () => ({ json: { ...GANADA, servicios_ids: ["s2", "s1"] } }) })
    montarMover()
    await elegirEtapa("Cliente")
    await dialogo()
    expect(screen.getAllByLabelText("Descripción")).toHaveLength(1)
    expect(valor("Descripción")).toBe("Soporte")
    expect(valor("Subtotal mensual")).toBe("")
  })

  it("si las cotizaciones no cargan, igual lo ofrece", async () => {
    servidor({
      "PATCH /oportunidades/o1": ganar,
      "GET /cotizaciones": () => ({ status: 500, json: { detail: "Error interno." } }),
    })
    montarMover()
    await elegirEtapa("Cliente")
    expect(await dialogo()).toBeTruthy()
  })

  it.each([undefined, false])("con contrato_pendiente = %s no pregunta nada", async (contrato_pendiente) => {
    const s = servidor({ "PATCH /oportunidades/o1": () => ({ json: { ...GANADA, contrato_pendiente } }) })
    montarMover()
    await elegirEtapa("Cliente")
    await waitFor(() => expect(onMovida).toHaveBeenCalled())
    await act(async () => {})
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(s.de("GET", "/cotizaciones")).toHaveLength(0)
  })

  it("a quien el servidor no dejaría crear el contrato no se le ofrece", async () => {
    servidor({ "PATCH /oportunidades/o1": () => ({ json: { ...GANADA, ejecutivo_id: "otra" } }) })
    montarMover({ perfil: VENDEDOR })
    await elegirEtapa("Cliente")
    await waitFor(() => expect(onMovida).toHaveBeenCalled())
    await act(async () => {})
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("«Después» y Escape cierran sin llamar a nada y devuelven el foco", async () => {
    const s = servidor({ "PATCH /oportunidades/o1": ganar })
    montarMover()
    for (const salir of [
      () => pulsar("Después"),
      () => act(async () => void fireEvent.keyDown(document.activeElement!, { key: "Escape" })),
    ]) {
      await elegirEtapa("Cliente")
      await dialogo()
      const antes = s.llamadas.filter((l) => l.metodo !== "GET").length
      await salir()
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
      expect(s.llamadas.filter((l) => l.metodo !== "GET")).toHaveLength(antes)
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Mover" })))
    }
  })

  it("«Es un pago único» lo guarda y la venta deja de estar pendiente", async () => {
    const s = servidor({
      "PATCH /oportunidades/o1": ganar,
      "POST /oportunidades/o1/sin-contrato": () => ({ json: { ...GANADA, contrato_pendiente: false } }),
    })
    montarMover()
    await elegirEtapa("Cliente")
    await dialogo()
    await pulsar("Es un pago único")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(s.de("POST", "/oportunidades/o1/sin-contrato")).toHaveLength(1)
    expect(onMovida).toHaveBeenLastCalledWith(expect.objectContaining({ contrato_pendiente: false }))
    expect(toast.success).toHaveBeenLastCalledWith("«Venta de prueba» quedó como pago único.")
  })

  it("si otra persona ya lo resolvió, cierra y lo dice", async () => {
    servidor({
      "PATCH /oportunidades/o1": ganar,
      "POST /oportunidades/o1/sin-contrato": () => ({
        status: 409,
        json: { detail: "Esta venta no tiene un contrato pendiente." },
      }),
    })
    montarMover()
    await elegirEtapa("Cliente")
    await dialogo()
    await pulsar("Es un pago único")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(toast.error).toHaveBeenCalledWith("Esta venta no tiene un contrato pendiente.")
  })

  it("si crear el contrato falla lo dice, conserva lo escrito y deja reintentar", async () => {
    let falla = true
    const s = servidor({
      "PATCH /oportunidades/o1": ganar,
      "GET /cotizaciones": () => ({ json: [COTIZACION_GANADA] }),
      "POST /contratos-recurrentes": () =>
        falla ? { status: 500, json: { detail: "Error interno." } } : { json: { id: "k1" } },
    })
    montarMover()
    await elegirEtapa("Cliente")
    await dialogo()
    llenarFechas()
    escribir("Nombre del contrato", "Soporte 2027")
    await pulsar("Crear contrato")
    const alerta = await screen.findByRole("alert")
    expect(alerta.textContent).toContain("La venta sigue ganada")
    expect(alerta.textContent).toContain("Error interno.")
    expect(valor("Nombre del contrato")).toBe("Soporte 2027")
    expect(valor("Inicio")).toBe("2027-01-01")

    falla = false
    await pulsar("Crear contrato")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(s.de("POST", "/contratos-recurrentes")[1].cuerpo).toMatchObject({
      empresa_id: "e1",
      contacto_id: "c1",
      oportunidad_id: "o1",
      lineas: [{ servicio_id: "s1", descripcion: "Soporte de prueba", monto_mensual: 301 }],
    })
    expect(onMovida).toHaveBeenLastCalledWith(expect.objectContaining({ id: "o1", contrato_pendiente: false }))
  })

  it("espera a que se cierre el diálogo de otra venta: nunca hay dos", async () => {
    const a = enEspera()
    servidor({
      "PATCH /oportunidades/o1": () => a.respuesta,
      "GET /oportunidades/o2/requisitos": requisitos([falta("valor", "Valor estimado")]),
    })
    montarMover({ otras: [OTRA] })
    await elegirEtapa("Cliente")
    await elegirEtapa("Demo", "Mover Otra venta")
    await screen.findByRole("dialog", { name: "Antes de pasar a Demo" })
    await a.llega({ json: GANADA })
    await act(async () => {})
    expect(screen.getAllByRole("dialog", { hidden: true })).toHaveLength(1)
    await pulsar("Cancelar")
    expect(await dialogo()).toBeTruthy()
    expect(screen.getAllByRole("dialog", { hidden: true })).toHaveLength(1)
  })
})
