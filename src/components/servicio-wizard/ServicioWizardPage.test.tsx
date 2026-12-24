import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ServicioWizardPage } from "@/components/servicio-wizard/ServicioWizardPage"
import { getConfiguracionGeneral, getServicio, upsertServicio } from "@/lib/config-api"
import { useAuthStore } from "@/store/auth-store"
import { apagarModulos } from "@/test/modulos"
import type { Perfil } from "@/types/perfil"
import type { Servicio } from "@/types/servicio"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/config-api", () => ({
  MOCK_ORGANIZACION_ID: "o",
  getConfiguracionGeneral: vi.fn(),
  getServicio: vi.fn(),
  listCategoriasServicio: vi.fn().mockResolvedValue([]),
  listTarifasInternas: vi.fn().mockResolvedValue([]),
  listTiposDocumento: vi.fn().mockResolvedValue([]),
  upsertServicio: vi.fn(),
  upsertTipoDocumento: vi.fn(),
  activarServicio: vi.fn(),
  archivarServicio: vi.fn(),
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

const config = (extra: object = {}) => ({
  usa_pilares: false,
  margen_agencia_default_pct: 30,
  comision_agencia_default_min_pct: 13,
  comision_agencia_default_max_pct: 20,
  ...extra,
})

const guardado = () => vi.mocked(upsertServicio).mock.calls[0][0]

async function montar(ruta = "/s") {
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/s" element={<ServicioWizardPage />} />
        <Route path="/s/:id" element={<ServicioWizardPage />} />
        <Route path="*" element={<ServicioWizardPage />} />
      </Routes>
    </MemoryRouter>,
  )
  await screen.findByRole("button", { name: "Guardar borrador" })
}

const paso = (nombre: RegExp) => fireEvent.click(screen.getByRole("button", { name: nombre }))
const escribir = (etiqueta: string | RegExp, valor: string) =>
  fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } })
const valor = (etiqueta: string | RegExp) => (screen.getByLabelText(etiqueta) as HTMLInputElement).value
const guardar = () => fireEvent.click(screen.getByRole("button", { name: "Guardar borrador" }))

function nombrar() {
  escribir("Nombre", "Licencia CRM")
  paso(/Modelo de cobro/)
}

describe("ServicioWizardPage: por unidad y módulo Proveedores", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apagarModulos()
    useAuthStore.setState({ perfil: { id: "p", organizacion_id: "o", equipo: "administrativo" } as Perfil })
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(config() as never)
    vi.mocked(upsertServicio).mockImplementation(async (s) => ({ ...s, id: "" }) as Servicio)
  })

  it("«Por unidad» pide unidad, plural sugerido y editable, y precio", async () => {
    await montar()
    nombrar()
    fireEvent.click(screen.getByRole("radio", { name: /Por unidad/ }))
    escribir("Unidad", "licencia")
    expect(valor("Plural")).toBe("licencias")
    escribir("Unidad", "sesión")
    expect(valor("Plural")).toBe("sesiones")
    escribir("Plural", "sesiones en sala")
    escribir("Unidad", "sesión guiada")
    expect(valor("Plural")).toBe("sesiones en sala")
    escribir(/^Precio por unidad/, "40,50")
    guardar()
    await waitFor(() => expect(upsertServicio).toHaveBeenCalled())
    expect(guardado()).toMatchObject({
      modelo_cobro: "por_unidad",
      unidad: "sesión guiada",
      unidad_plural: "sesiones en sala",
      precio_base_cliente: 40.5,
    })
  })

  it.each([
    ["sin unidad", "", "10", /unidad/i],
    ["sin precio", "equipo", "", /precio/i],
    ["con precio ambiguo", "equipo", "1.500", /dos formas/],
    ["con unidad muy larga", "x".repeat(41), "10", /40/],
  ])("por unidad %s no guarda", async (_caso, unidad, precio, mensaje) => {
    await montar()
    nombrar()
    fireEvent.click(screen.getByRole("radio", { name: /Por unidad/ }))
    escribir("Unidad", unidad)
    escribir(/^Precio por unidad/, precio)
    guardar()
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(mensaje))
    expect(upsertServicio).not.toHaveBeenCalled()
  })

  it("en recurrente la unidad es opcional", async () => {
    await montar()
    nombrar()
    fireEvent.click(screen.getByRole("radio", { name: /Servicio recurrente/ }))
    expect(screen.getByLabelText("Unidad (opcional)")).toBeTruthy()
    guardar()
    await waitFor(() => expect(upsertServicio).toHaveBeenCalled())
    expect(guardado().unidad).toBeUndefined()
    expect(guardado().unidad_plural).toBeUndefined()
  })

  it("en recurrente, borrar la unidad guardada manda null", async () => {
    vi.mocked(getServicio).mockResolvedValue({
      id: "s1",
      nombre: "Soporte",
      modelo_cobro: "fee_recurrente",
      tiene_fases: false,
      estado: "borrador",
      unidad: "licencia",
      unidad_plural: "licencias",
      precio_base_cliente: null,
    } as never)
    await montar("/s/s1")
    paso(/Modelo de cobro/)
    escribir("Unidad (opcional)", "")
    expect(valor("Plural")).toBe("")
    guardar()
    await waitFor(() => expect(upsertServicio).toHaveBeenCalled())
    expect(guardado()).toMatchObject({ unidad: null, unidad_plural: null })
  })

  it("con Proveedores encendido pide margen y comisión, sin decir «agencia»", async () => {
    await montar()
    paso(/Márgenes por defecto/)
    expect(screen.getByLabelText("Margen (%)")).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/agencia/i)
  })

  it("apagado no pide margen ni comisión y no los manda en un servicio nuevo", async () => {
    apagarModulos("proveedores")
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(config({ modulo_proveedores: false }) as never)
    await montar()
    expect(screen.queryByRole("button", { name: /Márgenes/ })).toBeNull()
    escribir("Nombre", "Consulta")
    paso(/Precio de catálogo/)
    expect(screen.queryByLabelText(/Margen|Comisión/)).toBeNull()
    guardar()
    await waitFor(() => expect(upsertServicio).toHaveBeenCalled())
    expect(guardado()).toMatchObject({
      margen_default_pct: null,
      comision_sugerida_min_pct: null,
      comision_sugerida_max_pct: null,
    })
    paso(/Revisión/)
    expect(document.body.textContent).not.toMatch(/Margen|Comisión/)
  })

  it("si el servidor rechaza el guardado, muestra su motivo", async () => {
    vi.mocked(upsertServicio).mockRejectedValue(new Error("Falta aplicar la migración 0111."))
    await montar()
    escribir("Nombre", "X")
    guardar()
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Falta aplicar la migración 0111."))
  })
})
