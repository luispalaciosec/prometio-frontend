import { fireEvent, render, screen } from "@testing-library/react"
import type { ComponentProps } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { LineaCotizacionForm } from "@/components/pipeline/LineaCotizacionForm"
import { apagarModulos, sinConfigurarModulos } from "@/test/modulos"
import { sinRegional } from "@/test/regional"

vi.mock("@/lib/config-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/config-api")>()),
  getConfiguracionGeneral: vi.fn().mockResolvedValue(null),
  getSugerenciaPrecio: vi.fn().mockRejectedValue(new Error("sin historial")),
}))

type Props = ComponentProps<typeof LineaCotizacionForm>

const SERVICIOS = [
  {
    id: "s1",
    nombre: "Diagnóstico",
    estado: "activo",
    modelo_cobro: "por_hora",
    precio_base_cliente: 100,
    config_fee: null,
    categoria_id: "cat1",
    categoria_nombre: "Consultoría",
    margen_default_pct: 25,
    comision_sugerida_min_pct: null,
  },
  {
    id: "s2",
    nombre: "Licencia CRM",
    estado: "activo",
    modelo_cobro: "por_unidad",
    precio_base_cliente: 50,
    config_fee: null,
    unidad: "licencia",
    unidad_plural: "licencias",
    categoria_id: "cat1",
  },
] as unknown as Props["servicios"]
const PROVEEDORES = [{ id: "prov1", nombre: "Imprenta Sur", activo: true }] as unknown as Props["proveedores"]
const CATEGORIAS = [{ id: "cat1", nombre: "Consultoría" }] as unknown as Props["categorias"]
const CONFIG = {
  margen_agencia_default_pct: 30,
  comision_agencia_default_min_pct: 13,
  tasa_impuesto_pct: 15,
  umbral_descuento_aprobacion_pct: 10,
} as unknown as NonNullable<Props["config"]>

const LINEA = {
  id: "l1",
  cotizacion_id: "cot1",
  servicio_id: "s1",
  proveedor_id: null,
  costo_proveedor: null,
  costos: [],
  margen_pct: null,
  comision_agencia_pct: null,
  cantidad: 2,
  descripcion: null,
  categoria_servicio_id: "cat1",
  precio_base_cliente_aplicado: null,
  precio_venta_base_manual: null,
  justificacion_precio: null,
  precio_venta_base: 100,
  subtotal_con_comision: 100,
  total_linea: 115,
} as unknown as NonNullable<Props["linea"]>

const LINEA_CON_COSTO = {
  ...LINEA,
  proveedor_id: "prov1",
  costo_proveedor: 200,
  margen_pct: 30,
  comision_agencia_pct: 13,
}
const COSTO = {
  id: "c1",
  linea_cotizacion_id: "l1",
  proveedor_id: "prov1",
  proveedor_nombre: "Imprenta Sur",
  descripcion: null,
  monto: 200,
}

function montar(props: Partial<Props> = {}) {
  const onSubmit = vi.fn()
  render(
    <LineaCotizacionForm
      modo="alta"
      servicios={SERVICIOS}
      proveedores={PROVEEDORES}
      categorias={CATEGORIAS}
      config={CONFIG}
      onSubmit={onSubmit}
      {...props}
    />,
  )
  return onSubmit
}

const escribir = (campo: RegExp | string, valor: string) =>
  fireEvent.change(screen.getByLabelText(campo), { target: { value: valor } })
const pulsar = (nombre: RegExp | string) => fireEvent.click(screen.getByRole("button", { name: nombre }))
function elegir(campo: string, opcion: RegExp) {
  fireEvent.focus(screen.getByLabelText(campo))
  fireEvent.click(screen.getByRole("option", { name: opcion }))
}

beforeEach(() => {
  sinConfigurarModulos()
  sinRegional()
})

describe("LineaCotizacionForm con Proveedores encendido (el flujo de siempre)", () => {
  it("catálogo a precio directo: cinco pasos y sin precio manual", () => {
    const onSubmit = montar()
    expect(screen.getByText("Paso 1 de 5")).toBeTruthy()
    elegir("Servicio", /Diagnóstico/)
    pulsar("Continuar")
    expect(screen.getByText("Paso 2 de 5")).toBeTruthy()
    pulsar("Continuar")
    expect(screen.getByText("Paso 3 de 5")).toBeTruthy()
    pulsar(/^Precio directo/)
    pulsar("Continuar")
    expect(screen.getByText("Paso 4 de 5")).toBeTruthy()
    escribir("Cantidad", "3")
    pulsar("Continuar")
    expect(screen.getByText("Paso 5 de 5")).toBeTruthy()
    expect(screen.getByText("Cantidad:").parentElement?.textContent).toBe("Cantidad: 3")
    expect(screen.getByText(/Subtotal línea/).textContent).toContain("$300,00")
    pulsar("Agregar línea")
    expect(onSubmit.mock.calls).toEqual([
      [
        {
          servicio_id: "s1",
          proveedor_id: null,
          costo_proveedor: null,
          margen_pct: null,
          comision_agencia_pct: null,
          cantidad: 3,
          descripcion: null,
          precio_venta_base_manual: null,
          justificacion_precio: null,
          categoria_servicio_id: null,
        },
      ],
    ])
  })

  it("catálogo con precio ajustado: exige el motivo", () => {
    const onSubmit = montar()
    elegir("Servicio", /Diagnóstico/)
    pulsar("Continuar")
    pulsar("Continuar")
    pulsar(/^Precio directo/)
    pulsar("Continuar")
    fireEvent.click(screen.getByLabelText(/Ajustar precio/))
    escribir("Precio base al cliente", "80.5")
    expect(screen.getByRole("button", { name: "Continuar" }).hasAttribute("disabled")).toBe(true)
    escribir("Motivo del precio", " Volumen ")
    pulsar("Continuar")
    pulsar("Agregar línea")
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      servicio_id: "s1",
      precio_venta_base_manual: 80.5,
      justificacion_precio: "Volumen",
      costo_proveedor: null,
    })
  })

  it("con proveedor: margen del servicio, comisión de la empresa y el proveedor elegido", () => {
    const onSubmit = montar()
    elegir("Servicio", /Diagnóstico/)
    pulsar("Continuar")
    pulsar("Continuar")
    pulsar("Con proveedor externo")
    pulsar("Continuar")
    escribir("Costo del proveedor", "200")
    elegir("Proveedor", /Imprenta Sur/)
    expect((screen.getByLabelText(/^Margen/) as HTMLInputElement).value).toBe("25")
    escribir(/^Comisión/, "15")
    pulsar("Continuar")
    pulsar("Agregar línea")
    expect(onSubmit.mock.calls[0][0]).toEqual({
      servicio_id: "s1",
      proveedor_id: "prov1",
      costo_proveedor: 200,
      margen_pct: 25,
      comision_agencia_pct: 15,
      cantidad: 1,
      descripcion: null,
      precio_venta_base_manual: null,
      justificacion_precio: null,
      categoria_servicio_id: null,
    })
  })

  it("a medida a precio directo: nombre, categoría y precio, sin motivo", () => {
    const onSubmit = montar()
    pulsar("No está en el catálogo")
    escribir("Nombre del ítem", "Taller interno")
    pulsar("Continuar")
    pulsar("Consultoría")
    pulsar("Continuar")
    pulsar(/^Precio directo/)
    pulsar("Continuar")
    escribir("Precio base al cliente", "500")
    expect(screen.queryByLabelText("Motivo del precio")).toBeNull()
    pulsar("Continuar")
    pulsar("Agregar línea")
    expect(onSubmit.mock.calls[0][0]).toEqual({
      servicio_id: null,
      proveedor_id: null,
      costo_proveedor: null,
      margen_pct: null,
      comision_agencia_pct: null,
      cantidad: 1,
      descripcion: "Taller interno",
      precio_venta_base_manual: 500,
      justificacion_precio: null,
      categoria_servicio_id: "cat1",
    })
  })

  it("edición con costo sin desglose: manda costo, proveedor, margen y comisión", () => {
    const onSubmit = montar({ modo: "edicion", linea: LINEA_CON_COSTO, cotizacionId: "cot1" })
    escribir("Costo del proveedor", "210")
    escribir(/^Margen/, "28")
    pulsar("Guardar")
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      proveedor_id: "prov1",
      costo_proveedor: 210,
      margen_pct: 28,
      comision_agencia_pct: 13,
      cantidad: 2,
    })
  })

  it("edición con desglose: no manda costo ni proveedor y deja editar los costos", () => {
    const onSubmit = montar({
      modo: "edicion",
      linea: { ...LINEA_CON_COSTO, costos: [COSTO] },
      cotizacionId: "cot1",
      onLineaCostosActualizada: vi.fn(),
    })
    expect(screen.getByRole("button", { name: "Editar costo" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Agregar otro costo" })).toBeTruthy()
    escribir("Cantidad", "4")
    pulsar("Guardar")
    const enviado = onSubmit.mock.calls[0][0]
    expect(enviado.proveedor_id).toBeUndefined()
    expect(enviado.costo_proveedor).toBeUndefined()
    expect(enviado).toMatchObject({ cantidad: 4, margen_pct: 30, comision_agencia_pct: 13 })
  })

  it("edición sin costo: guarda el precio ajustado", () => {
    const onSubmit = montar({
      modo: "edicion",
      linea: { ...LINEA, precio_venta_base_manual: 90, justificacion_precio: "Volumen" },
      cotizacionId: "cot1",
    })
    escribir("Precio base al cliente", "95")
    pulsar("Guardar")
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      cantidad: 2,
      precio_venta_base_manual: 95,
      justificacion_precio: "Volumen",
      costo_proveedor: null,
      proveedor_id: null,
    })
  })
})

describe("LineaCotizacionForm: textos, unidad y aviso", () => {
  function hastaMontos(servicio: RegExp, cobro: string) {
    elegir("Servicio", servicio)
    pulsar("Continuar")
    pulsar("Continuar")
    pulsar(cobro)
    pulsar("Continuar")
  }

  it("dice «Margen (%)», «Comisión (%)» y «Precio directo»", () => {
    montar()
    hastaMontos(/Diagnóstico/, "Con proveedor externo")
    expect(screen.getByLabelText("Margen (%)")).toBeTruthy()
    expect(screen.getByLabelText("Comisión (%)")).toBeTruthy()
    pulsar("Atrás")
    expect(screen.getByRole("button", { name: "Precio directo" })).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/agencia/i)
  })

  it("muestra la unidad del servicio en la cantidad y en el resumen", () => {
    montar()
    hastaMontos(/Licencia CRM/, "Precio directo")
    escribir("Cantidad", "3")
    expect(screen.getByText("licencias")).toBeTruthy()
    pulsar("Continuar")
    expect(screen.getByText("Cantidad:").parentElement?.textContent).toBe("Cantidad: 3 licencias")
  })

  it("avisa que pedirá aprobación solo con el control encendido", () => {
    montar({ config: { ...CONFIG, aprobar_descuento_directo: true } })
    hastaMontos(/Diagnóstico/, "Precio directo")
    fireEvent.click(screen.getByLabelText(/Ajustar precio/))
    escribir("Precio base al cliente", "90")
    expect(screen.queryByText(/pedirá aprobación/)).toBeNull()
    escribir("Precio base al cliente", "89")
    expect(screen.getByText(/pedirá aprobación/)).toBeTruthy()
  })

  it("con el control apagado (Geeks) no avisa", () => {
    montar()
    hastaMontos(/Diagnóstico/, "Precio directo")
    fireEvent.click(screen.getByLabelText(/Ajustar precio/))
    escribir("Precio base al cliente", "10")
    expect(screen.queryByText(/pedirá aprobación/)).toBeNull()
  })
})

describe("LineaCotizacionForm con Proveedores apagado", () => {
  beforeEach(() => apagarModulos("proveedores"))

  it("al agregar abre la pantalla única", () => {
    montar()
    expect(screen.queryByText(/Paso 1/)).toBeNull()
    expect(screen.getByLabelText("Precio")).toBeTruthy()
  })

  it("una línea sin costo se edita en la pantalla única", () => {
    montar({ modo: "edicion", linea: LINEA, cotizacionId: "cot1" })
    expect((screen.getByLabelText("Precio") as HTMLInputElement).value).toBe("100")
    expect(screen.queryByLabelText("Margen (%)")).toBeNull()
  })

  it("una línea con costos abre el formulario completo: se quitan, no se agregan ni cambian", () => {
    const onSubmit = montar({
      modo: "edicion",
      linea: { ...LINEA_CON_COSTO, costos: [COSTO] },
      cotizacionId: "cot1",
      onLineaCostosActualizada: vi.fn(),
    })
    expect(screen.getByRole("button", { name: "Eliminar costo" })).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Editar costo" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Agregar otro costo" })).toBeNull()
    escribir("Margen (%)", "20")
    escribir("Comisión (%)", "10")
    escribir("Cantidad", "5")
    pulsar("Guardar")
    const enviado = onSubmit.mock.calls[0][0]
    expect(enviado).toMatchObject({ margen_pct: 20, comision_agencia_pct: 10, cantidad: 5 })
    expect(enviado.costo_proveedor).toBeUndefined()
    expect(enviado.proveedor_id).toBeUndefined()
  })

  it("una línea con costo sin desglose muestra el costo y no lo manda", () => {
    const onSubmit = montar({ modo: "edicion", linea: LINEA_CON_COSTO, cotizacionId: "cot1" })
    expect(screen.queryByLabelText("Costo del proveedor")).toBeNull()
    expect(screen.queryByLabelText("Proveedor")).toBeNull()
    expect(screen.getByText(/Costo interno/).textContent).toContain("$200,00")
    pulsar("Guardar")
    const enviado = onSubmit.mock.calls[0][0]
    expect(enviado.costo_proveedor).toBeUndefined()
    expect(enviado.proveedor_id).toBeUndefined()
  })
})

describe("LineaCotizacionForm: cantidad con decimales", () => {
  it("una línea con 1,5 se edita y se guarda", () => {
    const onSubmit = montar({ modo: "edicion", linea: { ...LINEA, cantidad: 1.5 }, cotizacionId: "cot1" })
    pulsar("Guardar")
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ servicio_id: "s1", cantidad: 1.5 })
  })
})

describe("LineaCotizacionForm: menos frenos", () => {
  const SIN_PRECIO = [{ ...SERVICIOS[0], precio_base_cliente: null }] as unknown as Props["servicios"]
  function hastaMontos() {
    elegir("Servicio", /Diagnóstico/)
    pulsar("Continuar")
    pulsar("Continuar")
    pulsar("Precio directo")
    pulsar("Continuar")
  }

  it("un clic en «Continuar» del paso 4 muestra el paso 5 y no agrega; son dos botones distintos", () => {
    const onSubmit = montar()
    hastaMontos()
    const continuar = screen.getByRole("button", { name: "Continuar" })
    fireEvent.click(continuar)
    expect(screen.getByText("Paso 5 de 5")).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
    const agregar = screen.getByRole("button", { name: "Agregar línea" })
    expect(agregar).not.toBe(continuar)
    // Segundo clic de un doble clic: uno cae en el botón que ya no está, el otro en el que apareció debajo.
    fireEvent.click(continuar)
    fireEvent.click(agregar, { detail: 2 })
    expect(onSubmit).not.toHaveBeenCalled()
    fireEvent.click(agregar, { detail: 1 })
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it("al cambiar de paso el foco va al título del paso, no al abrir", () => {
    montar()
    expect(document.activeElement).toBe(document.body)
    elegir("Servicio", /Diagnóstico/)
    pulsar("Continuar")
    expect(document.activeElement?.textContent).toBe("Clasificación comercial")
  })

  it("a medida sin categoría se agrega, y el resumen lo dice", () => {
    const onSubmit = montar({ categorias: [] })
    pulsar("No está en el catálogo")
    escribir("Nombre del ítem", "Taller")
    pulsar("Continuar")
    expect(document.querySelector(".text-destructive")).toBeNull()
    pulsar("Continuar")
    pulsar("Precio directo")
    pulsar("Continuar")
    escribir("Precio base al cliente", "500")
    pulsar("Continuar")
    expect(screen.getByText("Categoría:").parentElement?.textContent).toBe("Categoría: Sin categoría")
    pulsar("Agregar línea")
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ categoria_servicio_id: null, justificacion_precio: null })
  })

  it("un servicio sin precio en el catálogo solo pide el precio", () => {
    const onSubmit = montar({ servicios: SIN_PRECIO })
    hastaMontos()
    expect(screen.queryByLabelText(/Ajustar precio/)).toBeNull()
    expect(screen.getByText("Escribe el precio para continuar.")).toBeTruthy()
    escribir("Precio base al cliente", "70")
    expect(screen.queryByLabelText("Motivo del precio")).toBeNull()
    pulsar("Continuar")
    pulsar("Agregar línea")
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ precio_venta_base_manual: 70, justificacion_precio: null })
  })

  it("el motivo solo aparece si el precio es distinto al del catálogo, al centavo", () => {
    montar()
    hastaMontos()
    fireEvent.click(screen.getByLabelText(/Ajustar precio/))
    expect(screen.queryByLabelText("Motivo del precio")).toBeNull()
    escribir("Precio base al cliente", "100.001")
    expect(screen.queryByLabelText("Motivo del precio")).toBeNull()
    escribir("Precio base al cliente", "99.99")
    expect(screen.getByLabelText("Motivo del precio")).toBeTruthy()
    expect(screen.getByText("Escribe el motivo del precio para continuar.")).toBeTruthy()
  })

  it("editar la cantidad de una línea vieja sin motivo no se frena", () => {
    const onSubmit = montar({
      modo: "edicion",
      linea: { ...LINEA, precio_venta_base_manual: 90 },
      cotizacionId: "cot1",
    })
    escribir("Cantidad", "4")
    pulsar("Guardar")
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })
})

it("al editar una línea sin categoría no le pone la de la venta", () => {
  const onSubmit = montar({
    modo: "edicion",
    linea: { ...LINEA, servicio_id: null, descripcion: "Taller", categoria_servicio_id: null, precio_venta_base_manual: 50 },
    categoriaInteresId: "cat1",
  })
  pulsar("Guardar")
  expect(onSubmit.mock.calls[0][0]).toMatchObject({ categoria_servicio_id: null })
})

describe("LineaCotizacionForm: el paso 4 solo pide lo del cobro elegido", () => {
  const COSTOS = ["Costo del proveedor", "Margen (%)", "Comisión (%)"]

  it("con precio directo no muestra ni usa el costo; al volver a costo, sí", () => {
    const onSubmit = montar()
    elegir("Servicio", /Diagnóstico/)
    pulsar("Continuar")
    pulsar("Continuar")
    pulsar("Con proveedor externo")
    pulsar("Continuar")
    escribir("Costo del proveedor", "80")
    escribir("Margen (%)", "40")
    pulsar("Atrás")
    pulsar("Precio directo")
    pulsar("Continuar")
    for (const campo of COSTOS) expect(screen.queryByLabelText(campo)).toBeNull()
    expect(document.body.textContent).not.toMatch(/defaults globales/)

    pulsar("Atrás")
    pulsar("Con proveedor externo")
    pulsar("Continuar")
    for (const campo of COSTOS) expect(screen.getByLabelText(campo)).toBeTruthy()

    pulsar("Atrás")
    pulsar("Precio directo")
    pulsar("Continuar")
    pulsar("Continuar")
    pulsar("Agregar línea")
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      proveedor_id: null,
      costo_proveedor: null,
      margen_pct: null,
      comision_agencia_pct: null,
      precio_venta_base_manual: null,
    })
  })
})

describe("LineaCotizacionForm: el subtotal es el de la línea completa", () => {
  const subtotal = () => screen.getByText(/^Subtotal línea/).parentElement?.textContent
  function hastaMontos(cobro: string) {
    elegir("Servicio", /Diagnóstico/)
    pulsar("Continuar")
    pulsar("Continuar")
    pulsar(cobro)
    pulsar("Continuar")
  }

  it("precio directo: 10 × 12 en los pasos 4 y 5", () => {
    montar()
    hastaMontos("Precio directo")
    fireEvent.click(screen.getByLabelText(/Ajustar precio/))
    escribir("Precio base al cliente", "12")
    escribir("Motivo del precio", "Volumen")
    escribir("Cantidad", "10")
    expect(subtotal()).toContain("$120,00")
    pulsar("Continuar")
    expect(subtotal()).toContain("$120,00")
  })

  it("con costos: costo, margen y comisión por 10 en los pasos 4 y 5", () => {
    montar()
    hastaMontos("Con proveedor externo")
    escribir("Costo del proveedor", "100")
    escribir("Margen (%)", "30")
    escribir("Comisión (%)", "10")
    escribir("Cantidad", "10")
    expect(subtotal()).toContain("$1.430,00")
    pulsar("Continuar")
    expect(subtotal()).toContain("$1.430,00")
  })

  it("al agregar con margen y comisión en blanco usa los que pondrá el servidor", () => {
    const onSubmit = montar()
    hastaMontos("Con proveedor externo")
    escribir("Costo del proveedor", "100")
    escribir("Margen (%)", "")
    escribir("Comisión (%)", "")
    escribir("Cantidad", "10")
    // 100 + 25 % del servicio + 13 % de la empresa.
    expect(subtotal()).toContain("$1.412,50")
    pulsar("Continuar")
    pulsar("Agregar línea")
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ margen_pct: null, comision_agencia_pct: null })
  })

  it.each([
    ["precio directo", LINEA, "$1.000,00"],
    ["con costos", { ...LINEA_CON_COSTO, costo_proveedor: 100, comision_agencia_pct: 10 }, "$1.430,00"],
  ])("al editar, %s", (_, linea, total) => {
    montar({ modo: "edicion", linea, cotizacionId: "cot1" })
    escribir("Cantidad", "10")
    expect(subtotal()).toContain(total)
  })

  it("con cantidad 0 es 0 y sin cantidad no inventa un monto", () => {
    montar()
    hastaMontos("Precio directo")
    escribir("Cantidad", "0")
    expect(subtotal()).toContain("$0,00")
    pulsar("Continuar")
    expect(subtotal()).toContain("$0,00")
    pulsar("Atrás")
    escribir("Cantidad", "")
    expect(subtotal()).toContain("—")
  })
})
