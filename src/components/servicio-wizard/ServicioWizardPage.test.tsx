import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ServicioWizardPage } from "@/components/servicio-wizard/ServicioWizardPage"
import { getConfiguracionGeneral, getServicio, upsertServicio } from "@/lib/config-api"
import { useAuthStore } from "@/store/auth-store"
import { reiniciarPilares } from "@/lib/pilares-store"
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

vi.mock("@/lib/api/pilar", async (original) => ({
  ...(await original<typeof import("@/lib/api/pilar")>()),
  listPilares: vi.fn(async () => [
    { id: "1", clave: "datos", nombre: "Datos", orden: 1, activo: true },
    { id: "2", clave: "viejo", nombre: "Viejo", orden: 2, activo: false },
  ]),
}))

// jsdom no trae lo que el Select de Radix usa al abrirse.
Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.scrollIntoView ??= () => {}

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
    reiniciarPilares()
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

  const porUnidad = (extra: object = {}) => ({
    id: "s1",
    nombre: "Licencia",
    modelo_cobro: "por_unidad",
    tiene_fases: false,
    estado: "borrador",
    unidad: "licencia",
    unidad_plural: "licencias",
    precio_base_cliente: 40,
    estimacion_interna_por_rol: {},
    ...extra,
  })

  it("la revisión muestra el precio y la unidad del servicio por unidad", async () => {
    await montar()
    nombrar()
    fireEvent.click(screen.getByRole("radio", { name: /Por unidad/ }))
    escribir("Unidad", "licencia")
    escribir(/^Precio por unidad/, "40,50")
    paso(/Revisión/)
    expect(screen.getByText("Precio por unidad, sin IVA").nextElementSibling?.textContent).toBe("$40,50")
    expect(screen.getByText("licencia / licencias")).toBeTruthy()
  })

  it("la revisión no muestra una unidad que el modelo de cobro no admite", async () => {
    await montar()
    nombrar()
    fireEvent.click(screen.getByRole("radio", { name: /Por unidad/ }))
    escribir("Unidad", "licencia")
    fireEvent.click(screen.getByRole("radio", { name: /Por hora/ }))
    paso(/Revisión/)
    expect(screen.queryByText("licencia / licencias")).toBeNull()
    expect(screen.getByText("Precio de catálogo, sin IVA").nextElementSibling?.textContent).toBe("—")
  })

  it.each([/Fee fijo/, /Servicio recurrente/])(
    "el precio por unidad sin guardar no pasa como precio de catálogo a %s",
    async (modelo) => {
      await montar()
      nombrar()
      fireEvent.click(screen.getByRole("radio", { name: /Por unidad/ }))
      escribir(/^Precio por unidad/, "40")
      fireEvent.click(screen.getByRole("radio", { name: modelo }))
      guardar()
      await waitFor(() => expect(upsertServicio).toHaveBeenCalled())
      expect(guardado().precio_base_cliente).toBeNull()
    },
  )

  it("tampoco pasa al fee fijo cambiando antes a «Por hora»", async () => {
    await montar()
    nombrar()
    fireEvent.click(screen.getByRole("radio", { name: /Por unidad/ }))
    escribir(/^Precio por unidad/, "40")
    fireEvent.click(screen.getByRole("radio", { name: /Por hora/ }))
    fireEvent.click(screen.getByRole("radio", { name: /Fee fijo/ }))
    guardar()
    await waitFor(() => expect(upsertServicio).toHaveBeenCalled())
    expect(guardado().precio_base_cliente).toBeNull()
  })

  it("con Proveedores apagado, el paso que solo tiene Contífico no se llama «Precio de catálogo»", async () => {
    apagarModulos("proveedores")
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(config({ modulo_proveedores: false }) as never)
    vi.mocked(getServicio).mockResolvedValue(porUnidad() as never)
    await montar("/s/s1")
    expect(screen.queryByRole("button", { name: /Precio de catálogo/ })).toBeNull()
    paso(/Producto en Contífico/)
    expect(screen.getByLabelText("Producto en Contífico (opcional)")).toBeTruthy()
  })

  it("el pilar guardado desactivado se sigue ofreciendo después de elegir otro", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(config({ usa_pilares: true }) as never)
    vi.mocked(getServicio).mockResolvedValue(porUnidad({ pilar: "viejo" }) as never)
    await montar("/s/s1")
    const abrir = () =>
      fireEvent.pointerDown(screen.getByRole("combobox", { name: "Pilar" }), { button: 0, pointerType: "mouse" })
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Pilar" }).textContent).toContain("desactivado"))
    abrir()
    fireEvent.click(await screen.findByRole("option", { name: "Datos" }))
    abrir()
    expect(await screen.findByRole("option", { name: "Viejo (desactivado)" })).toBeTruthy()
  })
})

describe("ServicioWizardPage: numeración, Siguiente y precio escrito", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apagarModulos()
    reiniciarPilares()
    useAuthStore.setState({ perfil: { id: "p", organizacion_id: "o", equipo: "administrativo" } as Perfil })
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(config() as never)
    vi.mocked(upsertServicio).mockImplementation(async (s) => ({ ...s, id: "" }) as Servicio)
  })

  const porUnidad = (extra: object = {}) => ({
    id: "s1",
    nombre: "Licencia CRM",
    modelo_cobro: "por_unidad",
    estado: "borrador",
    precio_base_cliente: 40,
    unidad: "licencia",
    unidad_plural: "licencias",
    ...extra,
  })
  const siguiente = () => fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
  const modelo = (nombre: RegExp) => fireEvent.click(screen.getByRole("radio", { name: nombre }))
  const enModelo = () => screen.queryByRole("radio", { name: /Por unidad/ }) !== null

  it("numera los pasos por su posición visible", async () => {
    await montar()
    const numeros = screen.getAllByRole("listitem").map((li) => li.textContent?.split(".")[0])
    expect(numeros).toEqual(numeros.map((_, i) => String(i + 1)))
    expect(numeros).toHaveLength(6)
  })

  it.each([
    ["sin unidad", "", "10", /unidad/i],
    ["sin precio", "equipo", "", /precio/i],
    ["con precio ambiguo", "equipo", "1.500", /dos formas/],
  ])("por unidad %s, «Siguiente» avisa y no avanza", async (_caso, unidad, precio, mensaje) => {
    await montar()
    nombrar()
    modelo(/Por unidad/)
    escribir("Unidad", unidad)
    escribir(/^Precio por unidad/, precio)
    siguiente()
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(mensaje))
    expect(enModelo()).toBe(true)
  })

  it("por unidad completo avanza; las pestañas y «Atrás» no se bloquean", async () => {
    await montar()
    nombrar()
    modelo(/Por unidad/)
    paso(/Revisión/)
    expect(enModelo()).toBe(false)
    paso(/Modelo de cobro/)
    fireEvent.click(screen.getByRole("button", { name: "Atrás" }))
    expect(enModelo()).toBe(false)
    paso(/Modelo de cobro/)
    escribir("Unidad", "licencia")
    escribir(/^Precio por unidad/, "40")
    siguiente()
    expect(enModelo()).toBe(false)
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("los demás modelos avanzan como hoy", async () => {
    await montar()
    nombrar()
    siguiente()
    expect(enModelo()).toBe(false)
  })

  it.each([false, true])(
    "el precio escrito antes de pasar por «Por unidad» se conserva (editado ahí: %s)",
    async (editado) => {
      vi.mocked(getServicio).mockResolvedValue(porUnidad({ modelo_cobro: "fee_fijo", unidad: null, unidad_plural: null, precio_base_cliente: 10 }) as never)
      await montar("/s/s1")
      paso(/Márgenes|Precio de catálogo/)
      escribir(/^Precio de catálogo/, "900")
      paso(/Modelo de cobro/)
      modelo(/Por unidad/)
      if (editado) {
        escribir(/^Precio por unidad/, "5")
      }
      modelo(/Fee fijo/)
      guardar()
      await waitFor(() => expect(upsertServicio).toHaveBeenCalled())
      expect(guardado().precio_base_cliente).toBe(900)
    },
  )
})

describe("ServicioWizardPage: campo con problema y revisión del fee", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apagarModulos()
    reiniciarPilares()
    useAuthStore.setState({ perfil: { id: "p", organizacion_id: "o", equipo: "administrativo" } as Perfil })
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(config() as never)
  })

  const siguiente = () => fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
  const invalido = (etiqueta: string | RegExp) => screen.getByLabelText(etiqueta).getAttribute("aria-invalid")

  it.each([
    ["sin unidad", "", "", "10", "Unidad", "licencia"],
    ["sin plural", "equipo", "", "10", "Plural", "equipos"],
    ["con plural muy largo", "equipo", "x".repeat(41), "10", "Plural", "equipos"],
    ["sin precio", "equipo", "equipos", "", /^Precio por unidad/, "10"],
    ["con precio ambiguo", "equipo", "equipos", "1.500", /^Precio por unidad/, "1500"],
  ])("por unidad %s: foco al campo, inválido hasta corregirlo", async (_caso, unidad, plural, precio, campo, bien) => {
    await montar()
    nombrar()
    fireEvent.click(screen.getByRole("radio", { name: /Por unidad/ }))
    escribir("Unidad", unidad)
    escribir("Plural", plural)
    escribir(/^Precio por unidad/, precio)
    siguiente()
    expect(document.activeElement).toBe(screen.getByLabelText(campo))
    expect(invalido(campo)).toBe("true")
    escribir(campo, bien)
    expect(invalido(campo)).toBeNull()
  })

  it("antes de pulsar «Siguiente» nada se marca inválido", async () => {
    await montar()
    nombrar()
    fireEvent.click(screen.getByRole("radio", { name: /Por unidad/ }))
    expect(invalido("Unidad")).toBeNull()
    expect(invalido(/^Precio por unidad/)).toBeNull()
  })

  it("la revisión del fee usa los nombres de los campos", async () => {
    vi.mocked(getServicio).mockResolvedValue({
      id: "s1",
      nombre: "Soporte",
      modelo_cobro: "fee_fijo",
      estado: "borrador",
      config_fee: { monto: 100, duracion_minima: 3, ciclo_renovacion: "mensual" },
      estimacion_interna_por_rol: {},
    } as never)
    await montar("/s/s1")
    paso(/Revisión/)
    const texto = screen.getByText("Fee").nextElementSibling?.textContent ?? ""
    expect(texto).toContain("Duración mínima 3")
    expect(texto).toContain("Ciclo de renovación mensual")
    expect(document.body.textContent).not.toMatch(/duracion_minima|ciclo_renovacion/)
  })
})
