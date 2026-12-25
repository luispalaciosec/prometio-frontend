import { act, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { CotizacionPage } from "@/pages/CotizacionPage"
import { OportunidadPage } from "@/pages/OportunidadPage"
import { useAuthStore } from "@/store/auth-store"
import { COTIZACION_GANADA, ETAPAS, OPORTUNIDAD, pulsar, servidor, SERVICIOS, VENDEDOR } from "@/test/mover"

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
  function ficha(guardada: object, pagoUnico?: () => { status?: number; json: unknown }) {
    let actual = guardada
    const s = servidor({
      "GET /oportunidades/o1": () => ({ json: actual }),
      "GET /config/etapas-pipeline": () => ({ json: ETAPAS }),
      "GET /servicios": () => ({ json: SERVICIOS }),
      "POST /oportunidades/o1/sin-contrato":
        pagoUnico ?? (() => ({ json: (actual = { ...PENDIENTE, contrato_pendiente: false }) })),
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
  async function aprobar(contrato_pendiente?: boolean) {
    let cotizacion: object = { ...COTIZACION_GANADA, estado: "enviada" }
    servidor({
      "GET /cotizaciones/q1": () => ({ json: cotizacion }),
      "GET /cotizaciones": () => ({ json: [cotizacion] }),
      "GET /oportunidades/o1": () => ({ json: OPORTUNIDAD }),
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
    await waitFor(() => expect(screen.queryByRole("button", { name: "Marcar aprobada" })).toBeNull())
    await act(async () => {})
  }

  it("ofrece el contrato si la venta lo espera", async () => {
    await aprobar(true)
    expect(await screen.findByRole("dialog", { name: TITULO })).toBeTruthy()
    expect((screen.getByLabelText("Subtotal mensual") as HTMLInputElement).value).toBe("301")
  })

  it("con un servidor anterior no pregunta", async () => {
    await aprobar()
    expect(screen.queryByRole("dialog")).toBeNull()
  })
})
