import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import type { ComponentProps } from "react"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { CotizacionConstructor } from "@/components/pipeline/CotizacionConstructor"
import { ApiError, ErrorSinConexion, FALLO_NUESTRO } from "@/lib/api-client"
import {
  createLinea,
  deleteLinea,
  ejecutarTransicion,
  getCotizacion,
  getPreviewAprobacion,
  updateLinea,
} from "@/lib/api/cotizacion"
import { sinConfigurarModulos } from "@/test/modulos"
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
  createLinea: vi.fn(),
  deleteLinea: vi.fn(),
  ejecutarTransicion: vi.fn(),
  getCotizacion: vi.fn(),
  getPreviewAprobacion: vi.fn(),
  updateLinea: vi.fn(),
}))

type Props = ComponentProps<typeof CotizacionConstructor>

const VENDEDOR = { id: "p1", equipo: "ventas", rol_ventas: "vendedor" }
const SUPERVISOR = { id: "p9", equipo: "ventas", rol_ventas: "supervisor" }
const LINEA = {
  id: "l1",
  cotizacion_id: "cot1",
  servicio_id: null,
  proveedor_id: null,
  costo_proveedor: null,
  costos: [],
  margen_pct: null,
  comision_agencia_pct: null,
  cantidad: 3,
  descripcion: "Taller",
  categoria_servicio_id: null,
  precio_base_cliente_aplicado: null,
  precio_venta_base_manual: 50,
  justificacion_precio: null,
  precio_venta_base: 50,
  subtotal_con_comision: 50,
  total_linea: 57.5,
}
const CONFIG = { tasa_impuesto_pct: 15, umbral_descuento_aprobacion_pct: 10, requiere_documento_alcance: true }

function montar(cotizacion: object = {}, extra: object = {}) {
  const onChange = vi.fn().mockResolvedValue(undefined)
  const props = (cambios: object, mas: object = {}) =>
    ({
      cotizacion: {
        id: "cot1",
        numero: "COT-1",
        estado: "borrador",
        requiere_aprobacion: false,
        aprobado_por: null,
        lineas: [LINEA],
        ...cotizacion,
        ...cambios,
      },
      perfil: VENDEDOR,
      ejecutivoId: "p1",
      servicios: [],
      proveedores: [],
      categorias: [],
      config: CONFIG,
      documentos: [],
      onChange,
      ...extra,
      ...mas,
    }) as unknown as Props
  const { rerender } = render(<CotizacionConstructor {...props({})} />)
  return { onChange, cambiar: (c: object) => rerender(<CotizacionConstructor {...props(c)} />) }
}
const boton = (name: string | RegExp) => screen.getByRole("button", { name })
const pulsar = (name: string | RegExp) => act(async () => void fireEvent.click(boton(name)))
const apagado = (el: HTMLElement) => el.getAttribute("aria-disabled") === "true" || el.hasAttribute("disabled")
const descrito = (el: HTMLElement) =>
  (el.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ")
const responde = (fila: object) => vi.mocked(ejecutarTransicion).mockResolvedValue(fila as never)

beforeEach(() => {
  vi.clearAllMocks()
  for (const api of [createLinea, deleteLinea, ejecutarTransicion, getCotizacion, updateLinea]) {
    vi.mocked(api).mockReset()
  }
  sinConfigurarModulos()
  sinRegional()
  vi.mocked(getPreviewAprobacion).mockResolvedValue({ requiere_aprobacion: false })
})

describe("el botón de enviar dice lo que hace", () => {
  it("marca como enviada y explica que el PDF lo mandas tú", async () => {
    montar()
    await screen.findByText("Sin aprobación por descuento")
    expect(apagado(boton("Marcar como enviada"))).toBe(false)
    expect(
      screen.getByText("Descarga el PDF y mándaselo a tu cliente. Aquí queda anotado que ya lo enviaste."),
    ).toBeTruthy()
  })

  it("si va a pedir aprobación, lo dice", async () => {
    vi.mocked(getPreviewAprobacion).mockResolvedValue({ requiere_aprobacion: true })
    montar()
    expect(await screen.findByRole("button", { name: "Pedir aprobación" })).toBeTruthy()
    expect(screen.queryByText(/ya lo enviaste/)).toBeNull()
  })

  it("si no se pudo saber, no adivina ni bloquea", async () => {
    vi.mocked(getPreviewAprobacion).mockRejectedValue(new Error("caído"))
    responde({ estado: "preparacion", aviso_enviado: true })
    montar()
    await pulsar("Marcar como enviada")
    expect(toast.success).toHaveBeenCalledWith(
      "Quedó esperando aprobación. Le avisamos por correo a quien aprueba.",
    )
  })

  it("sin líneas está apagado y dice por qué", async () => {
    montar({ lineas: [] })
    const enviar = boton("Marcar como enviada")
    expect(apagado(enviar)).toBe(true)
    expect(descrito(enviar)).toBe("Agrega al menos un producto o servicio.")
    await pulsar("Marcar como enviada")
    expect(ejecutarTransicion).not.toHaveBeenCalled()
  })

  it("sin el documento exigido está apagado, con enlace a esa sección", async () => {
    montar({ requiere_documento_alcance: true }, { documentos: [{ id: "d1", estado: "pendiente_aprobacion", version: 1 }] })
    const enviar = boton("Marcar como enviada")
    expect(apagado(enviar)).toBe(true)
    expect(descrito(enviar)).toBe("Falta el documento de alcance aprobado.")
    expect(screen.getByRole("link", { name: "Ir al documento" }).getAttribute("href")).toBe("#documento-alcance")
  })

  it.each([
    ["ya está aprobado", { documentos: [{ id: "d1", estado: "aprobado", version: 1 }] }],
    ["la empresa no lo exige", { config: { ...CONFIG, requiere_documento_alcance: false } }],
    ["no se han leído los documentos", { documentos: undefined }],
  ])("no se apaga si %s", (_caso, extra) => {
    montar({ requiere_documento_alcance: true }, extra)
    expect(apagado(boton("Marcar como enviada"))).toBe(false)
  })
})

describe("una cotización enviada", () => {
  it("dice cuándo la marcaste, en el día de la empresa", () => {
    montar({ estado: "enviada", enviada_en: "2027-01-02T03:00:00Z" })
    expect(screen.getByText(/^La marcaste como enviada el 1 ene 2027\./)).toBeTruthy()
    expect(screen.getByText(/Cuando te responda, marca aquí el resultado\./)).toBeTruthy()
  })

  it.each([undefined, null])("sin fecha (%s) no la inventa", (enviada_en) => {
    montar({ estado: "enviada", enviada_en })
    expect(screen.getByText(/^Está marcada como enviada\./)).toBeTruthy()
  })

  it("si la aprobaron, dice quién y que ya la puedes mandar", () => {
    montar({
      estado: "enviada",
      enviada_en: "2027-01-02T03:00:00Z",
      aprobado_por: "p9",
      aprobado_por_nombre: "Persona Jefe",
    })
    expect(screen.getByText(/^Aprobada por Persona Jefe\. Ya se la puedes mandar a tu cliente\./)).toBeTruthy()
    expect(screen.queryByText(/La marcaste/)).toBeNull()
  })
})

describe("qué pasó al cambiar de estado", () => {
  it.each([
    [VENDEDOR, true, "Quedó esperando aprobación. Le avisamos por correo a quien aprueba."],
    [VENDEDOR, false, "Quedó esperando aprobación. Pídele a tu supervisor que la revise."],
    [SUPERVISOR, false, "Quedó esperando aprobación. Tú puedes aprobarla aquí mismo."],
  ])("al pedir aprobación dice si hubo aviso (%#)", async (perfil, aviso_enviado, mensaje) => {
    vi.mocked(getPreviewAprobacion).mockResolvedValue({ requiere_aprobacion: true })
    responde({ estado: "preparacion", aviso_enviado })
    const { onChange } = montar({}, { perfil })
    await screen.findByRole("button", { name: "Pedir aprobación" })
    await pulsar("Pedir aprobación")
    expect(toast.success).toHaveBeenCalledWith(mensaje)
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it.each([
    ["enviada", "Marcar aprobada", { estado: "aprobada" }, "Anotado: tu cliente la aceptó."],
    ["enviada", "Marcar rechazada", { estado: "rechazada" }, "Anotado: tu cliente no la aceptó."],
    ["enviada", "Marcar vencida", { estado: "vencida" }, "Anotado: la cotización venció."],
    ["aprobada", "Marcar por facturar", { estado: "por_facturar" }, "Quedó por facturar."],
    ["borrador", "Marcar como enviada", { estado: "enviada" }, "Quedó marcada como enviada."],
  ])("%s → %s confirma", async (estado, accion, fila, mensaje) => {
    responde(fila)
    montar({ estado })
    await pulsar(accion)
    expect(toast.success).toHaveBeenCalledWith(mensaje)
  })

  it.each([
    ["Aprobar", { estado: "enviada", aviso_enviado: true }, "Aprobada. Le avisamos por correo a quien lleva la venta."],
    ["Aprobar", { estado: "enviada", aviso_enviado: false }, "Aprobada. Avísale a quien lleva la venta."],
    ["Rechazar", { estado: "rechazada", aviso_enviado: false }, "No quedó aprobada. Avísale a quien lleva la venta."],
  ])("quien decide (%s) sabe si se avisó", async (accion, fila, mensaje) => {
    responde(fila)
    montar({ estado: "preparacion" }, { perfil: SUPERVISOR })
    await pulsar(accion)
    expect(toast.success).toHaveBeenCalledWith(mensaje)
  })

  it("dos toques mandan una sola petición", async () => {
    vi.mocked(ejecutarTransicion).mockReturnValue(new Promise<never>(() => {}))
    montar({ estado: "enviada" })
    const marcar = boton("Marcar aprobada")
    fireEvent.click(marcar)
    fireEvent.click(marcar)
    await act(async () => {})
    expect(ejecutarTransicion).toHaveBeenCalledTimes(1)
  })

  it("si se cortó la conexión pero quedó, dice lo que quedó", async () => {
    vi.mocked(ejecutarTransicion).mockRejectedValue(new ErrorSinConexion())
    vi.mocked(getCotizacion).mockResolvedValue({ estado: "preparacion" } as never)
    const { onChange } = montar()
    await pulsar("Marcar como enviada")
    expect(toast.success).toHaveBeenCalledWith("Quedó esperando aprobación.")
    expect(toast.error).not.toHaveBeenCalled()
    expect(onChange).toHaveBeenCalled()
  })

  it.each([
    ["sigue igual", () => vi.mocked(getCotizacion).mockResolvedValue({ estado: "borrador" } as never)],
    ["tampoco se pudo leer", () => vi.mocked(getCotizacion).mockRejectedValue(new ErrorSinConexion())],
  ])("sin respuesta y %s: no afirma que no se hizo", async (_caso, preparar) => {
    vi.mocked(ejecutarTransicion).mockRejectedValue(new ApiError(500, FALLO_NUESTRO))
    preparar()
    montar()
    await pulsar("Marcar como enviada")
    expect(toast.success).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith(
      "No pudimos confirmar si el cambio quedó. Actualiza la página y revisa el estado antes de repetirlo.",
    )
  })

  it("un rechazo del servidor se muestra tal cual y se puede repetir", async () => {
    vi.mocked(ejecutarTransicion).mockRejectedValue(new ApiError(422, "Falta algo."))
    montar()
    await pulsar("Marcar como enviada")
    expect(toast.error).toHaveBeenCalledWith("Falta algo.")
    expect(getCotizacion).not.toHaveBeenCalled()
    await pulsar("Marcar como enviada")
    expect(ejecutarTransicion).toHaveBeenCalledTimes(2)
  })

  it("si solo falla la recarga, no dice que el cambio falló", async () => {
    responde({ estado: "aprobada" })
    const { onChange } = montar({ estado: "enviada" })
    onChange.mockRejectedValue(new Error("caído"))
    await pulsar("Marcar aprobada")
    expect(toast.success).toHaveBeenCalledWith("Anotado: tu cliente la aceptó.")
    expect(toast.error).toHaveBeenCalledWith("Ya quedó, pero la pantalla no se actualizó. Recarga la página.")
  })
})

describe("borrar una línea", () => {
  const dialogo = () => within(screen.getByRole("dialog"))
  const enDialogo = (name: string) => act(async () => void fireEvent.click(dialogo().getByRole("button", { name })))

  it("pide confirmación, y cancelar no borra y devuelve el foco", async () => {
    montar()
    await pulsar("Borrar Taller")
    expect(dialogo().getByText("¿Borrar «Taller»?")).toBeTruthy()
    expect(deleteLinea).not.toHaveBeenCalled()
    await enDialogo("Cancelar")
    expect(deleteLinea).not.toHaveBeenCalled()
    await waitFor(() => expect(document.activeElement).toBe(boton("Borrar Taller")))
  })

  it("al confirmar la borra, lo dice y deja el foco en la lista", async () => {
    vi.mocked(deleteLinea).mockResolvedValue(undefined)
    const { onChange, cambiar } = montar()
    onChange.mockImplementation(async () => cambiar({ lineas: [] }))
    await pulsar("Borrar Taller")
    await enDialogo("Borrar")
    expect(toast.success).toHaveBeenCalledWith("Línea borrada.")
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("list", { name: "Líneas de la cotización" })))
  })

  it("si ya estaba borrada, no es un error", async () => {
    vi.mocked(deleteLinea).mockRejectedValue(new ApiError(404, "No encontrado"))
    montar()
    await pulsar("Borrar Taller")
    await enDialogo("Borrar")
    expect(toast.success).toHaveBeenCalledWith("Línea borrada.")
  })

  it("si falla, el diálogo sigue abierto y dice por qué", async () => {
    vi.mocked(deleteLinea).mockRejectedValue(Object.assign(new ApiError(409, "Ya no es un borrador."), { explicado: true }))
    montar()
    await pulsar("Borrar Taller")
    await enDialogo("Borrar")
    expect(dialogo().getByRole("alert").textContent).toBe("Ya no es un borrador.")
  })
})

describe("líneas", () => {
  it("editar la cantidad no vuelve a mandar un precio que no cambió", async () => {
    vi.mocked(updateLinea).mockResolvedValue({} as never)
    montar()
    await pulsar("Editar")
    fireEvent.change(screen.getAllByLabelText("Cantidad")[0], { target: { value: "4" } })
    await pulsar("Guardar")
    const enviado = vi.mocked(updateLinea).mock.calls[0][0]
    expect(enviado).toMatchObject({ cantidad: 4, categoria_servicio_id: null })
    expect(enviado).not.toHaveProperty("precio_venta_base_manual")
    expect(enviado).not.toHaveProperty("justificacion_precio")
  })

  it("si no se sabe si se agregó, no dice que no: recarga y pide revisar", async () => {
    vi.mocked(createLinea).mockRejectedValue(new ErrorSinConexion())
    const { onChange } = montar()
    await pulsar("No está en el catálogo")
    fireEvent.change(screen.getByLabelText("Nombre del ítem"), { target: { value: "Otro" } })
    await pulsar("Continuar")
    await pulsar("Continuar")
    await pulsar("Precio directo")
    await pulsar("Continuar")
    fireEvent.change(screen.getByLabelText("Precio base al cliente"), { target: { value: "10" } })
    await pulsar("Continuar")
    await pulsar("Agregar línea")
    expect(createLinea).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(toast.error).toHaveBeenCalledWith(
      "No pudimos confirmar si la línea se agregó. Revisa la lista antes de repetirla.",
    )
  })
})
