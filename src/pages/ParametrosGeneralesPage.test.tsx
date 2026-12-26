import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { getConfiguracionGeneral, updateParametrosGenerales } from "@/lib/config-api"
import { leerVendeAPersonas, reiniciarVendeAPersonas } from "@/lib/vende-a-personas-store"
import { ParametrosGeneralesPage } from "@/pages/ParametrosGeneralesPage"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }))
vi.mock("@/lib/config-api", () => ({
  getConfiguracionGeneral: vi.fn(),
  updateParametrosGenerales: vi.fn(),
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
    dias_validez_cotizacion: 15,
    contrato_dias_aviso_renovacion: 30,
    linkedin_cooldown_horas: 24,
    linkedin_max_criterios_por_corrida: 3,
    linkedin_max_perfiles_por_corrida: 20,
    dias_anticipacion_cumpleanos: 7,
    lead_sla_minutos: 30,
    lead_horario_inicio: 8,
    lead_horario_fin: 18,
    score_monto_medio: null,
    score_monto_alto: null,
    ...extra,
  }) as ConfiguracionGeneral

async function montar(row: ConfiguracionGeneral = fila()) {
  vi.mocked(getConfiguracionGeneral).mockResolvedValue(row)
  vi.mocked(updateParametrosGenerales).mockResolvedValue(row)
  render(
    <MemoryRouter>
      <ParametrosGeneralesPage />
    </MemoryRouter>,
  )
  await screen.findByLabelText("Días de validez de una cotización")
}

const escribir = (etiqueta: RegExp, valor: string) =>
  fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } })
const guardar = () => fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
const MEDIANO = /^Venta mediana/
const GRANDE = /^Venta grande/

describe("ParametrosGeneralesPage: montos del puntaje de leads", () => {
  beforeEach(() => vi.clearAllMocks())

  it("lee los montos escritos y manda los dos", async () => {
    await montar()
    escribir(MEDIANO, "1500,50")
    escribir(GRANDE, "$ 8.000,00")
    guardar()
    await waitFor(() =>
      expect(updateParametrosGenerales).toHaveBeenCalledWith({
        score_monto_medio: 1500.5,
        score_monto_alto: 8000,
      }),
    )
  })

  it.each([
    ["ambiguo", "1.500", "8000", /dos formas/],
    ["mediano igual al grande", "800", "800", /menor que/],
    ["mediano mayor que el grande", "900", "800", /menor que/],
    ["solo uno", "900", "", /los dos/],
    ["cero", "0", "800", /mayor que 0/],
  ])("con un monto %s no guarda", async (_caso, medio, alto, mensaje) => {
    await montar()
    escribir(MEDIANO, medio)
    escribir(GRANDE, alto)
    guardar()
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(mensaje))
    expect(updateParametrosGenerales).not.toHaveBeenCalled()
  })

  it("al vaciar los dos manda null", async () => {
    await montar(fila({ score_monto_medio: 1500, score_monto_alto: 3000 }))
    escribir(MEDIANO, "")
    escribir(GRANDE, "")
    guardar()
    await waitFor(() =>
      expect(updateParametrosGenerales).toHaveBeenCalledWith({ score_monto_medio: null, score_monto_alto: null }),
    )
  })

  it("un monto guardado que no se toca no cambia (1500.125 se escribiría como ambiguo)", async () => {
    await montar(fila({ score_monto_medio: 1.125, score_monto_alto: 3000 }))
    escribir(/^Días de validez/, "20")
    guardar()
    await waitFor(() => expect(updateParametrosGenerales).toHaveBeenCalledWith({ dias_validez_cotizacion: 20 }))
  })

  it("un backend sin esos campos no los muestra", async () => {
    const row = fila()
    delete row.score_monto_medio
    delete row.score_monto_alto
    await montar(row)
    expect(screen.queryByLabelText(MEDIANO)).toBeNull()
  })
})

describe("ParametrosGeneralesPage: dónde se definen los pilares", () => {
  beforeEach(() => vi.clearAllMocks())

  it("guardado y marcado: enlaza a Categorías", async () => {
    await montar(fila({ usa_pilares: true }))
    const enlace = screen.getByRole("link", { name: "Servicios → Categorías" })
    expect(enlace.getAttribute("href")).toBe("/configuracion/servicios/categorias")
  })

  it("marcado sin guardar, o guardado y desmarcado, no lo muestra", async () => {
    await montar(fila({ usa_pilares: false }))
    const casilla = screen.getByRole("checkbox", { name: /Usar pilares/ })
    fireEvent.click(casilla)
    expect(screen.queryByRole("link", { name: "Servicios → Categorías" })).toBeNull()
  })

  it("guardado pero desmarcado en pantalla no lo muestra", async () => {
    await montar(fila({ usa_pilares: true }))
    fireEvent.click(screen.getByRole("checkbox", { name: /Usar pilares/ }))
    expect(screen.queryByRole("link", { name: "Servicios → Categorías" })).toBeNull()
  })
})

describe("ParametrosGeneralesPage: «También vendemos a personas»", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    reiniciarVendeAPersonas()
  })
  const casilla = () => screen.getByRole("checkbox", { name: /^También vendemos a personas/ })
  const AYUDA = "Podrás crear oportunidades solo con el contacto, sin una empresa."
  const AL_APAGAR = "Las que ya existen sin empresa siguen funcionando."

  it("apagada: explica qué permite; al guardarla, las demás pantallas se enteran", async () => {
    await montar()
    expect(casilla().getAttribute("aria-checked")).toBe("false")
    expect(screen.getByText(AYUDA)).toBeTruthy()
    fireEvent.click(casilla())
    vi.mocked(updateParametrosGenerales).mockResolvedValue(fila({ vende_a_personas: true }))
    guardar()
    await waitFor(() => expect(leerVendeAPersonas()).toBe(true))
    expect(updateParametrosGenerales).toHaveBeenCalledWith({ vende_a_personas: true })
  })

  it("al apagarla dice qué pasa con las que ya existen", async () => {
    await montar(fila({ vende_a_personas: true }))
    expect(screen.queryByText(AL_APAGAR)).toBeNull()
    fireEvent.click(casilla())
    expect(screen.getByText(AL_APAGAR)).toBeTruthy()
    guardar()
    await waitFor(() => expect(updateParametrosGenerales).toHaveBeenCalledWith({ vende_a_personas: false }))
  })

  it("sin la migración muestra el mensaje del servidor y sigue apagada para los demás", async () => {
    await montar()
    vi.mocked(updateParametrosGenerales).mockRejectedValue(new Error("Falta aplicar la migración 0116."))
    fireEvent.click(casilla())
    guardar()
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Falta aplicar la migración 0116."))
    expect(leerVendeAPersonas()).toBe(false)
  })
})
