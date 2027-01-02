import { act, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { CotizacionPage } from "@/pages/CotizacionPage"
import { OportunidadPage } from "@/pages/OportunidadPage"
import { useAuthStore } from "@/store/auth-store"
import { COTIZACION_GANADA, enEspera, ETAPAS, OPORTUNIDAD, pulsar, servidor, SERVICIOS, VENDEDOR } from "@/test/mover"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const TITULO = "Crear el contrato de la venta"
const AVISO = "Venta ganada sin contrato"
const PENDIENTE = { ...OPORTUNIDAD, etapa: "cierre_ganado", contrato_pendiente: true }

beforeEach(() => {
  vi.clearAllMocks()
  useAuthStore.setState({ perfil: VENDEDOR })
})
afterEach(() => vi.unstubAllGlobals())

describe("ficha de una venta sin contrato", () => {
  function ficha(
    guardada: object,
    pagoUnico?: () => { status?: number; json: unknown },
    rutas: Parameters<typeof servidor>[0] = {},
  ) {
    let actual = guardada
    const s = servidor({
      "GET /oportunidades/o1": () => ({ json: actual }),
      "GET /config/etapas-pipeline": () => ({ json: ETAPAS }),
      "GET /servicios": () => ({ json: SERVICIOS }),
      "POST /oportunidades/o1/sin-contrato":
        pagoUnico ?? (() => ({ json: (actual = { ...PENDIENTE, contrato_pendiente: false }) })),
      ...rutas,
    })
    render(
      <MemoryRouter initialEntries={["/pipeline/o1"]}>
        <Routes>
          <Route path="/pipeline/:id" element={<OportunidadPage />} />
        </Routes>
      </MemoryRouter>,
    )
    return s
  }

  it("lo avisa y «Crear contrato» abre el diálogo", async () => {
    ficha(PENDIENTE)
    expect(await screen.findByText(AVISO)).toBeTruthy()
    await pulsar("Crear contrato")
    expect(await screen.findByRole("dialog", { name: TITULO })).toBeTruthy()
  })

  it("mientras se preparan los datos bloquea los dos botones", async () => {
    const cotizaciones = enEspera()
    ficha(PENDIENTE, undefined, { "GET /cotizaciones": () => cotizaciones.respuesta })
    await screen.findByText(AVISO)
    await pulsar("Crear contrato")
    for (const name of ["Crear contrato", "Es un pago único"]) {
      expect((screen.getByRole("button", { name }) as HTMLButtonElement).disabled).toBe(true)
    }
    await cotizaciones.llega({ json: [] })
    expect(await screen.findByRole("dialog", { name: TITULO })).toBeTruthy()
  })

  it("si otra persona ya creó el contrato, no abre el diálogo y quita el aviso", async () => {
    let pendiente = true
    ficha(PENDIENTE, undefined, {
      "GET /oportunidades/o1": () => ({ json: { ...PENDIENTE, contrato_pendiente: pendiente } }),
    })
    await screen.findByText(AVISO)
    pendiente = false
    await pulsar("Crear contrato")
    await waitFor(() => expect(screen.queryByText(AVISO)).toBeNull())
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("«Es un pago único» quita el aviso", async () => {
    const s = ficha(PENDIENTE)
    await screen.findByText(AVISO)
    await pulsar("Es un pago único")
    await waitFor(() => expect(screen.queryByText(AVISO)).toBeNull())
    expect(s.de("POST", "/oportunidades/o1/sin-contrato")).toHaveLength(1)
  })

  it("si falla, lo dice y el aviso sigue", async () => {
    ficha(PENDIENTE, () => ({ status: 500, json: { detail: "Error interno." } }))
    await screen.findByText(AVISO)
    await pulsar("Es un pago único")
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("La venta sigue ganada")))
    expect(screen.getByText(AVISO)).toBeTruthy()
  })

  it("sin la clave en la respuesta no aparece", async () => {
    ficha({ ...OPORTUNIDAD, etapa: "cierre_ganado" })
    await screen.findByRole("button", { name: "Mover a…" })
    expect(screen.queryByText(AVISO)).toBeNull()
  })
})

describe("aprobar una cotización", () => {
  async function aprobar(contrato_pendiente?: boolean, otras: object[] = []) {
    let cotizacion: object = { ...COTIZACION_GANADA, estado: "enviada" }
    servidor({
      "GET /cotizaciones/q1": () => ({ json: cotizacion }),
      "GET /cotizaciones": () => ({ json: [cotizacion, ...otras] }),
      "GET /oportunidades/o1": () => ({ json: { ...OPORTUNIDAD, contrato_pendiente } }),
      "GET /servicios": () => ({ json: SERVICIOS }),
      "GET /config/general": () => ({ json: null }),
      "POST /cotizaciones/q1/marcar-aprobada": () => {
        cotizacion = COTIZACION_GANADA
        return { json: { ...COTIZACION_GANADA, contrato_pendiente } }
      },
    })
    render(
      <MemoryRouter initialEntries={["/cotizaciones/q1"]}>
        <Routes>
          <Route path="/cotizaciones/:id" element={<CotizacionPage />} />
        </Routes>
      </MemoryRouter>,
    )
    await screen.findByRole("button", { name: "Marcar aprobada" })
    await pulsar("Marcar aprobada")
    // Cerrarla pide confirmar.
    await screen.findByRole("dialog")
    await pulsar("Marcar aprobada")
    await waitFor(() => expect(screen.queryByRole("button", { name: "Marcar aprobada" })).toBeNull())
    await act(async () => {})
  }

  it("ofrece el contrato si la venta lo espera", async () => {
    await aprobar(true)
    expect(await screen.findByRole("dialog", { name: TITULO })).toBeTruthy()
    expect((screen.getByLabelText("Subtotal mensual") as HTMLInputElement).value).toBe("301")
  })

  it("rellena con la recién aprobada aunque haya otra más nueva", async () => {
    const [linea] = COTIZACION_GANADA.lineas
    await aprobar(true, [
      {
        ...COTIZACION_GANADA,
        id: "q2",
        numero: "COT-2",
        created_at: "2026-05-01T00:00:00Z",
        lineas: [{ ...linea, cantidad: 1, subtotal_con_comision: 99 }],
      },
    ])
    await screen.findByRole("dialog", { name: TITULO })
    expect((screen.getByLabelText("Subtotal mensual") as HTMLInputElement).value).toBe("301")
    expect(screen.getByText(/^COT-2 también tiene servicios recurrentes/)).toBeTruthy()
  })

  it("con un servidor anterior no pregunta", async () => {
    await aprobar()
    expect(screen.queryByRole("dialog")).toBeNull()
  })
})
