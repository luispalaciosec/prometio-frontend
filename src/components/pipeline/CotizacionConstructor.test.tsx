import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import type { ComponentProps } from "react"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { CotizacionConstructor } from "@/components/pipeline/CotizacionConstructor"
import { ApiError } from "@/lib/api-client"
import {
  createLinea,
  deleteLineaCosto,
  getPreviewAprobacion,
  sugerirLineasCotizacion,
  updateLinea,
} from "@/lib/api/cotizacion"
import { apagarModulos, sinConfigurarModulos } from "@/test/modulos"
import { sinRegional } from "@/test/regional"

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), message: vi.fn(), warning: vi.fn() },
}))
vi.mock("@/components/pipeline/DocumentoAlcanceSection", () => ({ DocumentoAlcanceSection: () => null }))
vi.mock("@/lib/config-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/config-api")>()),
  getConfiguracionGeneral: vi.fn().mockResolvedValue(null),
  getSugerenciaPrecio: vi.fn().mockRejectedValue(new Error("sin historial")),
}))
vi.mock("@/lib/api/cotizacion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/cotizacion")>()),
  getPreviewAprobacion: vi.fn(),
  updateLinea: vi.fn(),
  createLinea: vi.fn(),
  deleteLineaCosto: vi.fn(),
  sugerirLineasCotizacion: vi.fn(),
}))

// jsdom no lo trae; se usa al precargar una sugerencia.
Element.prototype.scrollIntoView ??= () => {}

type Props = ComponentProps<typeof CotizacionConstructor>

const SERVICIOS = [
  {
    id: "s2",
    nombre: "Licencia CRM",
    estado: "activo",
    modelo_cobro: "por_unidad",
    precio_base_cliente: 50,
    unidad: "licencia",
    unidad_plural: "licencias",
    config_fee: null,
  },
] as unknown as Props["servicios"]
const LINEA = {
  id: "l1",
  cotizacion_id: "cot1",
  servicio_id: "s2",
  proveedor_id: null,
  costo_proveedor: null,
  costos: [],
  margen_pct: null,
  comision_agencia_pct: null,
  cantidad: 3,
  descripcion: null,
  categoria_servicio_id: null,
  precio_base_cliente_aplicado: null,
  precio_venta_base_manual: null,
  justificacion_precio: null,
  precio_venta_base: 50,
  subtotal_con_comision: 50,
  total_linea: 57.5,
}
const CON_COSTO = {
  ...LINEA,
  proveedor_id: "prov1",
  costo_proveedor: 200,
  margen_pct: 30,
  comision_agencia_pct: 13,
}
const COSTOS = [
  { id: "c1", linea_cotizacion_id: "l1", proveedor_id: "prov1", proveedor_nombre: "Imprenta", descripcion: null, monto: 200 },
]

function montar(linea: object, estado = "borrador", requiereAprobacion = false) {
  const onChange = vi.fn().mockResolvedValue(undefined)
  const props = (l: object) =>
    ({
      cotizacion: { id: "cot1", numero: "COT-1", estado, requiere_aprobacion: requiereAprobacion, lineas: [l] },
      perfil: { id: "p1", equipo: "ventas", rol_ventas: "vendedor" },
      ejecutivoId: "p1",
      servicios: SERVICIOS,
      proveedores: [],
      categorias: [],
      config: { tasa_impuesto_pct: 15, umbral_descuento_aprobacion_pct: 10 },
      onChange,
    }) as unknown as Props
  const { rerender } = render(<CotizacionConstructor {...props(linea)} />)
  return { onChange, cambiar: (l: object) => rerender(<CotizacionConstructor {...props(l)} />) }
}
const pulsar = (nombre: string) => fireEvent.click(screen.getByRole("button", { name: nombre }))

beforeEach(() => {
  vi.clearAllMocks()
  sinConfigurarModulos()
  sinRegional()
  vi.mocked(getPreviewAprobacion).mockResolvedValue({ requiere_aprobacion: false })
})

describe("CotizacionConstructor: cantidad con unidad", () => {
  it.each(["borrador", "enviada"])("la muestra en una cotización %s", async (estado) => {
    montar({ ...LINEA, unidad: "licencia", unidad_plural: "licencias" }, estado)
    expect(await screen.findByText(/cantidad 3 licencias · \$150,00/)).toBeTruthy()
  })

  it("sin unidad se ve igual que hoy", async () => {
    montar({ ...LINEA, cantidad: 1200 }, "enviada")
    expect((await screen.findByText(/cantidad/)).textContent).toBe("Sin proveedor · cantidad 1200 · $60.000,00")
  })
})

describe("CotizacionConstructor: insignia de aprobación", () => {
  it("explica los motivos en texto", async () => {
    vi.mocked(getPreviewAprobacion).mockResolvedValue({
      requiere_aprobacion: true,
      motivos: ["comision_reducida", "descuento_catalogo", "otro_nuevo"],
    })
    montar(LINEA)
    expect(await screen.findByText("Pedirá aprobación al enviar")).toBeTruthy()
    const texto = screen.getByText(/^Motivo de la aprobación/).textContent ?? ""
    expect(texto).toMatch(/comisión/)
    expect(texto).toMatch(/catálogo/)
    expect(texto).not.toMatch(/otro_nuevo/)
  })

  it("sin el campo se ve como hoy", async () => {
    vi.mocked(getPreviewAprobacion).mockResolvedValue({ requiere_aprobacion: true })
    montar(LINEA)
    expect(await screen.findByText("Pedirá aprobación al enviar")).toBeTruthy()
    expect(screen.queryByText(/^Motivo de la aprobación/)).toBeNull()
  })

  it("se vuelve a consultar cuando cambia el precio de una línea", async () => {
    const { cambiar } = montar(LINEA)
    await screen.findByText("Sin aprobación por descuento")
    vi.mocked(getPreviewAprobacion).mockResolvedValue({ requiere_aprobacion: true })
    cambiar({ ...LINEA, precio_venta_base_manual: 10 })
    expect(await screen.findByText("Pedirá aprobación al enviar")).toBeTruthy()
  })
})

describe("CotizacionConstructor: guardar una línea con costo", () => {
  it("encendido manda costo y proveedor como hoy", async () => {
    montar(CON_COSTO)
    pulsar("Editar")
    pulsar("Guardar")
    await waitFor(() => expect(updateLinea).toHaveBeenCalled())
    expect(vi.mocked(updateLinea).mock.calls[0][0]).toMatchObject({ proveedor_id: "prov1", costo_proveedor: 200 })
  })

  it("apagado no manda ni costo ni proveedor", async () => {
    apagarModulos("proveedores")
    montar(CON_COSTO)
    pulsar("Editar")
    pulsar("Guardar")
    await waitFor(() => expect(updateLinea).toHaveBeenCalled())
    const enviado = vi.mocked(updateLinea).mock.calls[0][0]
    expect(enviado).not.toHaveProperty("proveedor_id")
    expect(enviado).not.toHaveProperty("costo_proveedor")
    expect(enviado).toMatchObject({ margen_pct: 30, comision_agencia_pct: 13, cantidad: 3 })
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("si el costo cambió y solo falla la recarga, lo dice", async () => {
    vi.mocked(deleteLineaCosto).mockResolvedValue(CON_COSTO as never)
    const { onChange } = montar({ ...CON_COSTO, costos: COSTOS })
    onChange.mockRejectedValue(new Error("caído"))
    pulsar("Eliminar costo")
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Ya quedó, pero la pantalla no se actualizó. Recarga la página."),
    )
  })

  it("al quitar el último costo muestra el mensaje del servidor", async () => {
    apagarModulos("proveedores")
    const detalle =
      "Esta línea se quedaría sin precio. Elimínala y agrégala de nuevo con un precio directo."
    vi.mocked(deleteLineaCosto).mockRejectedValue(new ApiError(422, detalle))
    montar({ ...CON_COSTO, costos: COSTOS })
    pulsar("Eliminar costo")
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(detalle))
  })
})

describe("CotizacionConstructor con Proveedores apagado", () => {
  beforeEach(() => apagarModulos("proveedores"))

  it("una línea sin costo dice «Precio directo»", async () => {
    montar({ ...LINEA, cantidad: 2 })
    expect((await screen.findByText(/cantidad 2/)).textContent).toMatch(/^Precio directo/)
    expect(document.body.textContent).not.toMatch(/proveedor/i)
  })

  it("el asistente muestra la unidad, no habla de proveedor y agrega directo", async () => {
    vi.mocked(sugerirLineasCotizacion).mockResolvedValue({
      sugerencias: [
        {
          servicio_id: "s2",
          servicio_nombre_sugerido: "Licencia CRM",
          cantidad: 4,
          descripcion: "Para ventas",
          requiere_proveedor: true,
          motivo: "Lo pidió",
        },
      ],
    })
    vi.mocked(createLinea).mockResolvedValue({} as never)
    montar(LINEA)
    fireEvent.change(screen.getByLabelText("Pedido del cliente"), { target: { value: "licencias" } })
    pulsar("Sugerir líneas")
    expect((await screen.findByText(/Lo pidió/)).textContent).toBe("Cantidad 4 licencias · Lo pidió")
    expect(document.body.textContent).not.toMatch(/proveedor/i)
    pulsar("Agregar esta línea")
    await waitFor(() => expect(createLinea).toHaveBeenCalled())
  })
})

it("el asistente encendido sigue diciendo si va con proveedor", async () => {
  vi.mocked(sugerirLineasCotizacion).mockResolvedValue({
    sugerencias: [
      {
        servicio_id: null,
        servicio_nombre_sugerido: "Impresión",
        cantidad: 2,
        descripcion: "Volantes",
        requiere_proveedor: true,
        motivo: "Externo",
      },
    ],
  })
  montar(LINEA)
  fireEvent.change(screen.getByLabelText("Pedido del cliente"), { target: { value: "volantes" } })
  pulsar("Sugerir líneas")
  expect((await screen.findByText(/Externo/)).textContent).toBe("Cantidad 2 · con proveedor · Externo")
  expect(screen.getByRole("button", { name: "Revisar en formulario" })).toBeTruthy()
})

describe("CotizacionConstructor: cancelar una sugerencia de la IA", () => {
  const campo = (nombre: string) => screen.getByLabelText(nombre) as HTMLInputElement

  async function revisarYCancelar() {
    vi.mocked(sugerirLineasCotizacion).mockResolvedValue({
      sugerencias: [
        {
          servicio_id: null,
          servicio_nombre_sugerido: "Impresión",
          cantidad: 7,
          descripcion: "Volantes",
          requiere_proveedor: false,
          motivo: "Externo",
        },
      ],
    })
    montar(LINEA)
    fireEvent.change(screen.getByLabelText("Pedido del cliente"), { target: { value: "volantes" } })
    pulsar("Sugerir líneas")
    fireEvent.click(await screen.findByRole("button", { name: "Revisar en formulario" }))
    expect(campo("Nombre del ítem").value).toBe("Volantes")
    pulsar("Cancelar")
    expect(screen.queryByDisplayValue("Volantes")).toBeNull()
    expect(screen.queryByText("Contexto de la sugerencia")).toBeNull()
  }

  it("vacía el formulario por pasos", async () => {
    await revisarYCancelar()
    expect(screen.getByText("Paso 1 de 5")).toBeTruthy()
    pulsar("No está en el catálogo")
    expect(campo("Nombre del ítem").value).toBe("")
  })

  it("vacía la pantalla única", async () => {
    apagarModulos("proveedores")
    await revisarYCancelar()
    expect(campo("Cantidad").value).toBe("1")
    pulsar("No está en el catálogo")
    expect(campo("Nombre del ítem").value).toBe("")
  })
})

describe("CotizacionConstructor: aprobación después de enviar", () => {
  const conMotivos = () =>
    vi.mocked(getPreviewAprobacion).mockResolvedValue({
      requiere_aprobacion: true,
      motivos: ["comision_reducida"],
    })

  it("en preparación dice «Espera aprobación» y muestra el motivo", async () => {
    conMotivos()
    montar(LINEA, "preparacion", true)
    expect(screen.getByText("Espera aprobación")).toBeTruthy()
    expect(screen.queryByText("Pedirá aprobación al enviar")).toBeNull()
    expect((await screen.findByText(/^Motivo de la aprobación:/)).textContent).toMatch(/comisión/)
  })

  it("en preparación, si el preview falla la etiqueta sigue y no hay motivo", async () => {
    vi.mocked(getPreviewAprobacion).mockRejectedValue(new Error("caído"))
    montar(LINEA, "preparacion", true)
    await waitFor(() => expect(getPreviewAprobacion).toHaveBeenCalled())
    expect(screen.getByText("Espera aprobación")).toBeTruthy()
    expect(screen.queryByText(/^Motivo de la aprobación/)).toBeNull()
  })

  it.each(["enviada", "aprobada", "rechazada"])("en %s no anuncia nada ni pide el preview", (estado) => {
    conMotivos()
    montar(LINEA, estado, true)
    expect(screen.queryByText(/aprobación al enviar|Espera aprobación|^Motivo de la aprobación/)).toBeNull()
    expect(getPreviewAprobacion).not.toHaveBeenCalled()
  })
})

describe("CotizacionConstructor: foco y doble envío al agregar una línea", () => {
  const buscador = () => screen.getByRole("combobox", { name: "Servicio" })
  const encabezado = () => screen.getByRole("heading", { name: "Nueva línea" })

  function elegirServicio() {
    fireEvent.focus(buscador())
    fireEvent.click(screen.getByRole("option", { name: "Licencia CRM" }))
  }

  /** Deja el formulario listo para «Agregar línea»: pantalla única o el último de los 5 pasos. */
  function preparar(pantalla: "única" | "por pasos") {
    if (pantalla === "única") {
      apagarModulos("proveedores")
    }
    montar(LINEA)
    elegirServicio()
    if (pantalla === "por pasos") {
      pulsar("Continuar")
      pulsar("Continuar")
      pulsar("Precio directo")
      pulsar("Continuar")
      pulsar("Continuar")
    }
  }

  const formulario = () => screen.getByRole("button", { name: "Agregar línea" }).closest("form")!

  it("al cargar no roba el foco", () => {
    montar(LINEA)
    expect(document.activeElement).toBe(document.body)
  })

  it.each(["única", "por pasos"] as const)(
    "pantalla %s: va al encabezado «Nueva línea» sin abrir ninguna lista",
    async (pantalla) => {
      vi.mocked(createLinea).mockResolvedValue({} as never)
      preparar(pantalla)
      pulsar("Agregar línea")
      await waitFor(() => expect(document.activeElement).toBe(encabezado()))
      expect(screen.queryByRole("listbox")).toBeNull()
    },
  )

  it.each([
    ["única", false, "smooth"],
    ["por pasos", true, "auto"],
  ] as const)("pantalla %s: dice «Agregando…», qué se agregó, y lo muestra", async (pantalla, menosMovimiento, behavior) => {
    vi.stubGlobal("matchMedia", () => ({ matches: menosMovimiento }))
    const mostrar = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {})
    let terminar!: () => void
    vi.mocked(createLinea).mockReturnValue(
      new Promise((resolve) => (terminar = () => resolve({ ...LINEA, cantidad: 2 } as never))),
    )
    preparar(pantalla)
    pulsar("Agregar línea")
    expect(screen.getByRole("button", { name: "Agregando…" }).getAttribute("aria-disabled")).toBe("true")
    expect(toast.success).not.toHaveBeenCalled()
    await act(async () => terminar())
    expect(toast.success).toHaveBeenCalledExactlyOnceWith("Agregaste Licencia CRM: $100,00.")
    expect(mostrar).toHaveBeenCalledWith({ behavior, block: "nearest" })
    expect(mostrar.mock.contexts.at(-1)).toBe(document.getElementById("linea-l1"))
    mostrar.mockRestore()
    vi.unstubAllGlobals()
  })

  it.each(["única", "por pasos"] as const)(
    "pantalla %s: si el foco está en otro campo no se mueve",
    async (pantalla) => {
      let terminar!: () => void
      vi.mocked(createLinea).mockReturnValue(new Promise<never>((resolve) => (terminar = resolve as () => void)))
      preparar(pantalla)
      pulsar("Agregar línea")
      const otro = screen.getByLabelText("Pedido del cliente")
      otro.focus()
      await act(async () => terminar())
      expect(document.activeElement).toBe(otro)
      expect(screen.queryByRole("listbox")).toBeNull()
    },
  )

  it.each([
    [true, true],
    [false, false],
  ])("con el encabezado visible (%s) no desplaza la página", async (visible, preventScroll) => {
    const caja = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockReturnValue({ top: visible ? 10 : 5000, bottom: visible ? 30 : 5020 } as DOMRect)
    const enfocar = vi.spyOn(HTMLElement.prototype, "focus")
    vi.mocked(createLinea).mockResolvedValue({} as never)
    preparar("única")
    enfocar.mockClear()
    pulsar("Agregar línea")
    await waitFor(() => expect(enfocar).toHaveBeenCalledWith({ preventScroll }))
    caja.mockRestore()
    enfocar.mockRestore()
  })

  it.each(["única", "por pasos"] as const)(
    "pantalla %s: dos envíos seguidos crean una sola línea y tras un fallo se puede reintentar",
    async (pantalla) => {
      let fallar!: () => void
      vi.mocked(createLinea).mockReturnValueOnce(
        new Promise<never>((_resolve, reject) => (fallar = () => reject(new Error("caído")))),
      )
      vi.mocked(createLinea).mockResolvedValue({} as never)
      preparar(pantalla)
      const form = formulario()
      fireEvent.submit(form)
      fireEvent.submit(form)
      expect(createLinea).toHaveBeenCalledTimes(1)
      await act(async () => fallar())
      expect(toast.error).toHaveBeenCalled()
      expect(formulario()).toBe(form)
      fireEvent.submit(form)
      await waitFor(() => expect(createLinea).toHaveBeenCalledTimes(2))
      expect(vi.mocked(createLinea).mock.calls[1][0]).toEqual(vi.mocked(createLinea).mock.calls[0][0])
    },
  )
})

it("en preparación el aviso bajo los PDF no habla de descuento", () => {
  montar(LINEA, "preparacion", true)
  expect(screen.getByText("Requiere aprobación")).toBeTruthy()
  expect(screen.queryByText(/por descuento/)).toBeNull()
})
