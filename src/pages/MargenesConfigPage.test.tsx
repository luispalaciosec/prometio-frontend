import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/lib/api-client"

import { getConfiguracionGeneral, updateConfiguracionGeneral } from "@/lib/config-api"
import { MargenesConfigPage } from "@/pages/MargenesConfigPage"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/config-api", () => ({
  MOCK_ORGANIZACION_ID: "o",
  getConfiguracionGeneral: vi.fn(),
  createConfiguracionGeneral: vi.fn(),
  updateConfiguracionGeneral: vi.fn(),
}))

// jsdom no lo trae y los controles de Radix dentro de un formulario lo usan.
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
)

const fila = (extra: Partial<ConfiguracionGeneral> = {}) =>
  ({
    margen_agencia_default_pct: 30,
    comision_agencia_default_min_pct: 13,
    comision_agencia_default_max_pct: 20,
    umbral_descuento_aprobacion_pct: 10,
    multiplicador_escalamiento_supervisor: 2,
    tasa_impuesto_pct: 15,
    horas_laborales_mes: 160,
    ...extra,
  }) as ConfiguracionGeneral

const INTERRUPTOR = "Pedir aprobación por descuentos en precio directo"

async function montar(extra: Partial<ConfiguracionGeneral> = {}) {
  vi.mocked(getConfiguracionGeneral).mockResolvedValue(fila(extra))
  vi.mocked(updateConfiguracionGeneral).mockResolvedValue(fila(extra))
  render(<MargenesConfigPage />)
  await screen.findByLabelText("Umbral de descuento que pide aprobación (%)")
}

const guardar = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
  await waitFor(() => expect(updateConfiguracionGeneral).toHaveBeenCalled())
  return vi.mocked(updateConfiguracionGeneral).mock.calls[0][0] as Record<string, unknown>
}

describe("MargenesConfigPage", () => {
  beforeEach(() => vi.clearAllMocks())

  it("encendido muestra margen y comisión, sin decir «agencia»", async () => {
    await montar()
    expect(screen.getByLabelText("Margen por defecto (%)")).toBeTruthy()
    expect(screen.getByLabelText("Comisión mínima (%)")).toBeTruthy()
    expect(screen.getByLabelText("Comisión máxima (%)")).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/agencia/i)
  })

  it("apagado no muestra margen ni comisión y guardar no los manda", async () => {
    await montar({ modulo_proveedores: false })
    expect(screen.queryByLabelText(/Margen|Comisión/)).toBeNull()
    const cuerpo = await guardar()
    expect(Object.keys(cuerpo).filter((k) => k.startsWith("margen") || k.startsWith("comision"))).toEqual([])
    expect(cuerpo.tasa_impuesto_pct).toBe(15)
  })

  it("el interruptor de precio directo lleva su ayuda y se guarda", async () => {
    await montar({ aprobar_descuento_directo: false })
    const interruptor = screen.getByRole("switch", { name: INTERRUPTOR })
    expect(screen.getByText(/Los trabajos a medida no se controlan, porque no tienen precio de catálogo/)).toBeTruthy()
    fireEvent.click(interruptor)
    expect((await guardar()).aprobar_descuento_directo).toBe(true)
  })

  it("sin el campo en la respuesta, el interruptor no aparece ni se manda", async () => {
    await montar()
    expect(screen.queryByRole("switch")).toBeNull()
    expect(await guardar()).not.toHaveProperty("aprobar_descuento_directo")
  })

  it("al guardar otro campo sin tocar el interruptor, no manda su clave", async () => {
    await montar({ aprobar_descuento_directo: false })
    fireEvent.change(screen.getByLabelText("Umbral de descuento que pide aprobación (%)"), { target: { value: "12" } })
    const cuerpo = await guardar()
    expect(cuerpo.umbral_descuento_aprobacion_pct).toBe(12)
    expect(cuerpo).not.toHaveProperty("aprobar_descuento_directo")
  })

  it("si se cambia y se devuelve a como estaba, tampoco la manda", async () => {
    await montar({ aprobar_descuento_directo: true })
    const interruptor = screen.getByRole("switch", { name: INTERRUPTOR })
    fireEvent.click(interruptor)
    fireEvent.click(interruptor)
    expect(await guardar()).not.toHaveProperty("aprobar_descuento_directo")
  })

  it("si el servidor rechaza el guardado, muestra su mensaje y conserva lo escrito", async () => {
    await montar({ aprobar_descuento_directo: false })
    vi.mocked(updateConfiguracionGeneral).mockRejectedValue(new ApiError(409, "Falta aplicar la migración 0111."))
    fireEvent.click(screen.getByRole("switch", { name: INTERRUPTOR }))
    fireEvent.change(screen.getByLabelText("Umbral de descuento que pide aprobación (%)"), { target: { value: "12" } })
    await guardar()
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Falta aplicar la migración 0111."))
    expect(toast.success).not.toHaveBeenCalled()
    expect((screen.getByLabelText("Umbral de descuento que pide aprobación (%)") as HTMLInputElement).value).toBe("12")
    expect(screen.getByRole("switch", { name: INTERRUPTOR }).getAttribute("aria-checked")).toBe("true")
  })
})
