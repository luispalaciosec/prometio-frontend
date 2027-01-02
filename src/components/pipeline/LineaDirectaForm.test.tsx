import { fireEvent, render, screen } from "@testing-library/react"
import type { ComponentProps } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { LineaDirectaForm } from "@/components/pipeline/LineaDirectaForm"
import { apagarModulos } from "@/test/modulos"
import { sinRegional } from "@/test/regional"

vi.mock("@/lib/config-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/config-api")>()),
  getSugerenciaPrecio: vi.fn().mockRejectedValue(new Error("sin historial")),
}))

type Props = ComponentProps<typeof LineaDirectaForm>

const base = { estado: "activo", config_fee: null, categoria_id: "cat1", categoria_nombre: "Software" }
const SERVICIOS = [
  { ...base, id: "s1", nombre: "Soporte", modelo_cobro: "por_hora", precio_base_cliente: 100 },
  {
    ...base,
    id: "s2",
    nombre: "Licencia CRM",
    modelo_cobro: "por_unidad",
    precio_base_cliente: 50,
    unidad: "licencia",
    unidad_plural: "licencias",
  },
  { ...base, id: "s3", nombre: "Consultoría sin precio", modelo_cobro: "por_hora", precio_base_cliente: null },
  {
    ...base,
    id: "s4",
    nombre: "Mantenimiento",
    modelo_cobro: "fee_recurrente",
    precio_base_cliente: null,
    config_fee: { monto: 12.345, duracion_minima: 1, ciclo_renovacion: "mensual" },
  },
] as unknown as Props["servicios"]
const CATEGORIAS = [{ id: "cat1", nombre: "Software" }] as unknown as Props["categorias"]
const config = (cambios = {}) =>
  ({
    tasa_impuesto_pct: 15,
    umbral_descuento_aprobacion_pct: 10,
    aprobar_descuento_directo: true,
    ...cambios,
  }) as unknown as NonNullable<Props["config"]>
const LINEA = {
  id: "l1",
  servicio_id: "s2",
  costo_proveedor: null,
  cantidad: 3,
  unidad: "puesto",
  unidad_plural: "puestos",
  descripcion: "Plan anual",
  categoria_servicio_id: "cat1",
  precio_venta_base_manual: 40,
  justificacion_precio: "Compra anual",
} as unknown as NonNullable<Props["linea"]>

function montar(props: Partial<Props> = {}) {
  const onSubmit = vi.fn()
  render(
    <LineaDirectaForm
      modo="alta"
      servicios={SERVICIOS}
      categorias={CATEGORIAS}
      config={config()}
      onSubmit={onSubmit}
      {...props}
    />,
  )
  return onSubmit
}

const campo = (nombre: RegExp | string) => screen.getByLabelText(nombre) as HTMLInputElement
const escribir = (nombre: RegExp | string, valor: string) =>
  fireEvent.change(campo(nombre), { target: { value: valor } })
const pulsar = (nombre: RegExp | string) => fireEvent.click(screen.getByRole("button", { name: nombre }))
function elegirServicio(opcion: RegExp) {
  const quitar = screen.queryByRole("button", { name: "Quitar selección" })
  if (quitar) {
    fireEvent.click(quitar)
  }
  fireEvent.focus(campo("Servicio"))
  fireEvent.click(screen.getByRole("option", { name: opcion }))
}
const descripcionDe = (el: HTMLElement) =>
  (el.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ")

beforeEach(() => {
  sinRegional()
  apagarModulos("proveedores")
})

describe("LineaDirectaForm: agregar", () => {
  it("es una sola pantalla sin costos, margen ni comisión", () => {
    montar()
    expect(screen.queryByText(/Paso \d/)).toBeNull()
    expect(document.body.textContent).not.toMatch(/proveedor|margen|comisi/i)
  })

  it("con el precio del catálogo sin tocar no manda precio manual ni pide motivo", () => {
    const onSubmit = montar()
    elegirServicio(/Licencia CRM/)
    escribir("Cantidad", "3")
    expect(campo("Precio").value).toBe("50")
    expect(descripcionDe(campo("Precio"))).toContain("Por licencia · catálogo: $50,00")
    expect(descripcionDe(campo("Cantidad"))).toBe("licencias")
    expect(screen.queryByLabelText("Motivo del precio")).toBeNull()
    expect(screen.getByText("$150,00")).toBeTruthy()
    pulsar("Agregar línea")
    expect(onSubmit.mock.calls).toEqual([
      [
        {
          servicio_id: "s2",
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

  it("el precio de un recurrente sale de su monto, aunque escrito a mano sería ambiguo", () => {
    const onSubmit = montar()
    elegirServicio(/Mantenimiento/)
    expect(campo("Precio").value).toBe("12,345")
    pulsar("Agregar línea")
    expect(onSubmit.mock.calls[0][0].precio_venta_base_manual).toBeNull()
  })

  it("con el precio cambiado exige el motivo, atado a su campo", () => {
    const onSubmit = montar()
    elegirServicio(/Licencia CRM/)
    escribir("Precio", "40,50")
    pulsar("Agregar línea")
    expect(onSubmit).not.toHaveBeenCalled()
    const motivo = campo("Motivo del precio")
    expect(motivo.getAttribute("aria-invalid")).toBe("true")
    expect(descripcionDe(motivo)).toContain("Escribe el motivo del precio.")
    expect(document.activeElement).toBe(motivo)
    escribir("Motivo del precio", " Compra anual ")
    pulsar("Agregar línea")
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      precio_venta_base_manual: 40.5,
      justificacion_precio: "Compra anual",
    })
  })

  it("un servicio sin precio pide el precio y no un motivo", () => {
    const onSubmit = montar()
    elegirServicio(/sin precio/)
    pulsar("Agregar línea")
    expect(onSubmit).not.toHaveBeenCalled()
    expect(descripcionDe(campo("Precio"))).toContain("Escribe el precio.")
    escribir("Precio", "200")
    expect(screen.queryByLabelText("Motivo del precio")).toBeNull()
    pulsar("Agregar línea")
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      servicio_id: "s3",
      precio_venta_base_manual: 200,
      justificacion_precio: null,
    })
  })

  it("a medida pide solo nombre y precio", () => {
    const onSubmit = montar()
    pulsar("No está en el catálogo")
    pulsar("Agregar línea")
    expect(onSubmit).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(campo("Nombre del ítem"))
    expect(screen.getByText("Escribe el nombre del ítem.")).toBeTruthy()
    expect(screen.getByText("Escribe el precio.")).toBeTruthy()
    expect(screen.getByText("Categoría (opcional)")).toBeTruthy()
    escribir("Nombre del ítem", "Taller")
    escribir("Precio", "1.500,50")
    expect(screen.queryByLabelText("Motivo del precio")).toBeNull()
    pulsar("Agregar línea")
    expect(onSubmit.mock.calls[0][0]).toEqual({
      servicio_id: null,
      proveedor_id: null,
      costo_proveedor: null,
      margen_pct: null,
      comision_agencia_pct: null,
      cantidad: 1,
      descripcion: "Taller",
      precio_venta_base_manual: 1500.5,
      justificacion_precio: null,
      categoria_servicio_id: null,
    })
  })

  it("la categoría elegida se puede quitar", () => {
    const onSubmit = montar()
    pulsar("No está en el catálogo")
    escribir("Nombre del ítem", "Taller")
    escribir("Precio", "10")
    pulsar("Software")
    pulsar("Agregar línea")
    expect(onSubmit.mock.calls[0][0].categoria_servicio_id).toBe("cat1")
    pulsar("Software")
    expect(screen.getByRole("button", { name: "Software" }).getAttribute("aria-pressed")).toBe("false")
    pulsar("Agregar línea")
    expect(onSubmit.mock.calls[1][0].categoria_servicio_id).toBeNull()
  })

  it.each([
    ["1.500", /se puede leer de dos formas/],
    ["abc", /No se entiende el monto/],
    ["-5", /no puede ser negativo/],
  ])("con el precio «%s» explica el problema y no envía", (texto, mensaje) => {
    const onSubmit = montar()
    elegirServicio(/Soporte/)
    escribir("Precio", texto)
    pulsar("Agregar línea")
    expect(onSubmit).not.toHaveBeenCalled()
    expect(descripcionDe(campo("Precio"))).toMatch(mensaje)
    expect(document.activeElement).toBe(campo("Precio"))
  })

  it("sin servicio o con una cantidad vacía o negativa no envía", () => {
    const onSubmit = montar()
    escribir("Cantidad", "")
    pulsar("Agregar línea")
    expect(descripcionDe(campo("Servicio"))).toContain("Elige un servicio.")
    expect(campo("Servicio").getAttribute("aria-invalid")).toBe("true")
    expect(descripcionDe(campo("Cantidad"))).toContain("Escribe una cantidad")
    elegirServicio(/Soporte/)
    escribir("Cantidad", "-1")
    pulsar("Agregar línea")
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("cambiar de servicio vuelve a poner su precio", () => {
    montar()
    elegirServicio(/Soporte/)
    escribir("Precio", "80")
    elegirServicio(/Licencia CRM/)
    expect(campo("Precio").value).toBe("50")
    expect(screen.queryByLabelText("Motivo del precio")).toBeNull()
  })

  it("arranca con la sugerencia de la IA y su precio de catálogo", () => {
    const onSubmit = montar({
      prefillAlta: {
        sinCatalogo: false,
        servicio_id: "s1",
        descripcion: "Soporte de arranque",
        cantidad: 2,
        caminoProveedor: true,
        justificacion_precio: "",
        motivo: "m",
        categoria_servicio_id: null,
      },
    })
    expect(campo("Precio").value).toBe("100")
    pulsar("Agregar línea")
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      servicio_id: "s1",
      cantidad: 2,
      descripcion: "Soporte de arranque",
      precio_venta_base_manual: null,
      costo_proveedor: null,
    })
  })
})

describe("LineaDirectaForm: aviso de aprobación", () => {
  const aviso = () => screen.queryByText(/pedirá aprobación/)

  it("sale con 89 y no con 90 (umbral 10 sobre 100)", () => {
    montar()
    elegirServicio(/Soporte/)
    escribir("Precio", "90")
    expect(aviso()).toBeNull()
    escribir("Precio", "89")
    expect(aviso()?.textContent).toBe("11% bajo el catálogo: pedirá aprobación")
    escribir("Precio", "110")
    expect(aviso()).toBeNull()
  })

  it("no sale con el control apagado ni con un backend que no lo conoce", () => {
    montar({ config: config({ aprobar_descuento_directo: false }) })
    elegirServicio(/Soporte/)
    escribir("Precio", "10")
    expect(aviso()).toBeNull()
  })

  it("no sale sin el campo", () => {
    montar({ config: config({ aprobar_descuento_directo: undefined }) })
    elegirServicio(/Soporte/)
    escribir("Precio", "10")
    expect(aviso()).toBeNull()
  })
})

describe("LineaDirectaForm: editar", () => {
  it("conserva precio, motivo y la unidad congelada de la línea; el servicio no se cambia", () => {
    const onSubmit = montar({ modo: "edicion", linea: LINEA })
    expect(campo("Precio").value).toBe("40")
    expect(descripcionDe(campo("Cantidad"))).toBe("puestos")
    expect(screen.queryByRole("button", { name: "No está en el catálogo" })).toBeNull()
    expect(screen.getByRole("button", { name: "Servicio: Licencia CRM" }).hasAttribute("disabled")).toBe(true)
    escribir("Cantidad", "1")
    expect(descripcionDe(campo("Cantidad"))).toBe("puesto")
    pulsar("Guardar")
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      servicio_id: "s2",
      cantidad: 1,
      descripcion: "Plan anual",
      precio_venta_base_manual: 40,
      justificacion_precio: "Compra anual",
    })
  })

  it("volver al precio del catálogo quita el precio manual", () => {
    const onSubmit = montar({ modo: "edicion", linea: LINEA })
    escribir("Precio", "50")
    pulsar("Guardar")
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      precio_venta_base_manual: null,
      justificacion_precio: null,
    })
  })
})

describe("LineaDirectaForm: precio negativo, descripción y accesibilidad", () => {
  const subtotal = () => screen.getByText(/^Subtotal/).nextElementSibling?.textContent

  it("con precio negativo no avisa descuento ni muestra un subtotal negativo", () => {
    montar()
    elegirServicio(/Soporte/)
    escribir("Precio", "-5")
    expect(screen.queryByText(/pedirá aprobación/)).toBeNull()
    expect(subtotal()).toBe("—")
  })

  const prefillAlta = {
    sinCatalogo: false,
    servicio_id: "s1",
    descripcion: "De la sugerencia",
    cantidad: 1,
    caminoProveedor: false,
    justificacion_precio: "",
    motivo: "m",
    categoria_servicio_id: null,
  }

  it("al cambiar de servicio limpia la descripción que la persona no tocó", () => {
    montar({ prefillAlta })
    expect(campo(/^Descripción/).value).toBe("De la sugerencia")
    elegirServicio(/Licencia CRM/)
    expect(campo(/^Descripción/).value).toBe("")
  })

  it("al cambiar de origen limpia la descripción que la persona no tocó", () => {
    montar({ prefillAlta })
    pulsar("No está en el catálogo")
    expect(campo("Nombre del ítem").value).toBe("")
  })

  it("conserva la descripción que la persona escribió", () => {
    montar({ prefillAlta })
    escribir(/^Descripción/, "Mía")
    elegirServicio(/Licencia CRM/)
    expect(campo(/^Descripción/).value).toBe("Mía")
    pulsar("No está en el catálogo")
    expect(campo("Nombre del ítem").value).toBe("Mía")
  })

  it("la región de aviso existe siempre y no se oculta con display:none", () => {
    montar()
    const region = screen.getByRole("status")
    expect(region.textContent).toBe("")
    expect(region.className).not.toMatch(/hidden/)
    elegirServicio(/Soporte/)
    escribir("Precio", "10")
    expect(screen.getByRole("status")).toBe(region)
    expect(region.textContent).toContain("pedirá aprobación")
  })

  it("Servicio y Precio se anuncian como obligatorios", () => {
    montar()
    expect(campo("Servicio").getAttribute("aria-required")).toBe("true")
    expect(campo("Precio").getAttribute("aria-required")).toBe("true")
  })

  it("a medida sin categorías creadas no muestra ningún error y se agrega", () => {
    const onSubmit = montar({ categorias: [] })
    pulsar("No está en el catálogo")
    expect(screen.queryByText(/categoría/i)).toBeNull()
    escribir("Nombre del ítem", "Taller")
    escribir("Precio", "10")
    pulsar("Agregar línea")
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })
})

describe("LineaDirectaForm: cantidad y catálogo cambiado", () => {
  it.each([
    ["0", 0],
    ["1.5", 1.5],
  ])("acepta la cantidad %s", (texto, cantidad) => {
    const onSubmit = montar()
    elegirServicio(/Soporte/)
    escribir("Cantidad", texto)
    pulsar("Agregar línea")
    expect(onSubmit.mock.calls[0][0].cantidad).toBe(cantidad)
  })

  it.each([
    ["igual", 40],
    ["menor", 30],
  ])("una línea con precio manual lo conserva si el catálogo quedó %s", (_caso, catalogo) => {
    const servicios = SERVICIOS.map((s) => (s.id === "s2" ? { ...s, precio_base_cliente: catalogo } : s))
    const onSubmit = montar({ modo: "edicion", linea: LINEA, servicios })
    expect(campo("Precio").value).toBe("40")
    expect(screen.queryByText(/pedirá aprobación/)).toBeNull()
    pulsar("Guardar")
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      precio_venta_base_manual: 40,
      justificacion_precio: "Compra anual",
    })
  })

  it("editar la cantidad de una línea con precio distinto y sin motivo no se frena; cambiar el precio sí", () => {
    const onSubmit = montar({ modo: "edicion", linea: { ...LINEA, justificacion_precio: null } })
    escribir("Cantidad", "5")
    pulsar("Guardar")
    expect(onSubmit).toHaveBeenCalledTimes(1)
    escribir("Precio", "45")
    pulsar("Guardar")
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(campo("Motivo del precio"))
  })
})

it("al editar una línea sin categoría no le pone la de la venta", () => {
  const onSubmit = montar({
    modo: "edicion",
    linea: { ...LINEA, servicio_id: null, categoria_servicio_id: null },
    categoriaInteresId: "cat1",
  })
  pulsar("Guardar")
  expect(onSubmit.mock.calls[0][0]).toMatchObject({ categoria_servicio_id: null })
})
