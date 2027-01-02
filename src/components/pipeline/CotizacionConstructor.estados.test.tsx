import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import type { ComponentProps } from "react"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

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
/** Deja responder la comprobación de aprobación: hasta entonces no se puede enviar. */
const alDia = () => act(async () => {})
const pulsar = async (name: string | RegExp) => {
  await alDia()
  await act(async () => void fireEvent.click(boton(name)))
}
const enDialogo = (name: string) =>
  act(async () => void fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name })))
/** Las que cierran la cotización preguntan antes. */
const confirmar = async (name: string) => {
  await pulsar(name)
  await enDialogo(name)
}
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
    await alDia()
    expect(
      screen.getByText("Cuando la marques como enviada te diremos si necesita aprobación."),
    ).toBeTruthy()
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

  it.each([
    ["borrador", "Falta el documento de alcance aprobado."],
    ["pendiente_aprobacion", "El documento de alcance espera aprobación."],
  ])("con el documento exigido en %s está apagado, con enlace a esa sección", async (estado, motivo) => {
    montar({ requiere_documento_alcance: true }, { documentos: [{ id: "d1", estado, version: 1 }] })
    const enviar = boton("Marcar como enviada")
    expect(apagado(enviar)).toBe(true)
    expect(descrito(enviar)).toBe(motivo)
    await alDia()
    expect(screen.getAllByText(motivo)).toHaveLength(1)
    expect(screen.queryByText(/Descarga el PDF/)).toBeNull()
    expect(screen.getByRole("link", { name: "Ir al documento" }).getAttribute("href")).toBe("#documento-alcance")
  })

  it.each([
    ["ya está aprobado", { documentos: [{ id: "d1", estado: "aprobado", version: 1 }] }],
    ["la empresa no lo exige", { config: { ...CONFIG, requiere_documento_alcance: false } }],
    ["no se han leído los documentos", { documentos: undefined }],
  ])("no se apaga si %s", async (_caso, extra) => {
    montar({ requiere_documento_alcance: true }, extra)
    await alDia()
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
    await (estado === "enviada" ? confirmar : pulsar)(accion)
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
    await pulsar("Marcar aprobada")
    const marcar = within(screen.getByRole("dialog")).getByRole("button", { name: "Marcar aprobada" })
    fireEvent.click(marcar)
    fireEvent.click(marcar)
    await alDia()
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
    await confirmar("Marcar aprobada")
    expect(toast.success).toHaveBeenCalledWith("Anotado: tu cliente la aceptó.")
    expect(toast.error).toHaveBeenCalledWith("Ya quedó, pero la pantalla no se actualizó. Recarga la página.")
  })
})

describe("las que cierran la cotización preguntan antes", () => {
  it.each([
    ["Marcar aprobada", /la venta queda ganada/i, "default"],
    ["Marcar rechazada", /se cierra como rechazada/, "outline"],
    ["Marcar vencida", /se cierra como vencida/, "outline"],
  ])("%s: dice qué va a pasar, y cancelar no hace nada", async (accion, queHace, variante) => {
    montar({ estado: "enviada" })
    expect(boton(accion).dataset.variant).toBe(variante)
    await pulsar(accion)
    expect(within(screen.getByRole("dialog")).getByText(queHace)).toBeTruthy()
    await enDialogo("Cancelar")
    expect(ejecutarTransicion).not.toHaveBeenCalled()
    await waitFor(() => expect(document.activeElement).toBe(boton(accion)))
  })

  it("al confirmar, el foco va a la explicación del estado nuevo", async () => {
    responde({ estado: "rechazada" })
    const { onChange, cambiar } = montar({ estado: "enviada" })
    onChange.mockImplementation(async () => cambiar({ estado: "rechazada" }))
    await confirmar("Marcar rechazada")
    expect(screen.queryByRole("dialog")).toBeNull()
    await waitFor(() =>
      expect(document.activeElement?.textContent).toBe("Esta cotización ya no cambia de estado."),
    )
  })
})

describe("la comprobación de aprobación es de las líneas de ahora", () => {
  it("al cambiar un precio, enviar espera a que responda la nueva", async () => {
    const { cambiar } = montar()
    await alDia()
    expect(apagado(boton("Marcar como enviada"))).toBe(false)

    let responder!: (fila: { requiere_aprobacion: boolean }) => void
    vi.mocked(getPreviewAprobacion).mockReturnValue(new Promise((resolve) => (responder = resolve)))
    cambiar({ lineas: [{ ...LINEA, precio_venta_base_manual: 10 }] })
    expect(apagado(boton("Marcar como enviada"))).toBe(true)
    expect(screen.queryByText(/Descarga el PDF/)).toBeNull()
    await pulsar("Marcar como enviada")
    expect(ejecutarTransicion).not.toHaveBeenCalled()

    await act(async () => responder({ requiere_aprobacion: true }))
    expect(apagado(boton("Pedir aprobación"))).toBe(false)
  })

  it("si la línea se guardó y no se pudo recargar, vuelve a comprobar", async () => {
    vi.mocked(updateLinea).mockResolvedValue({} as never)
    const { onChange } = montar()
    onChange.mockRejectedValue(new Error("caído"))
    await pulsar("Editar")
    vi.mocked(getPreviewAprobacion).mockResolvedValue({ requiere_aprobacion: true } as never)
    await pulsar("Guardar")
    expect(apagado(boton("Pedir aprobación"))).toBe(false)
  })

  it("espera desde que se guarda la línea, y si la comprobación falla se libera", async () => {
    let guardada!: () => void
    vi.mocked(updateLinea).mockReturnValue(new Promise((resolve) => (guardada = () => resolve({} as never))))
    const { onChange, cambiar } = montar()
    onChange.mockImplementation(async () => cambiar({ lineas: [{ ...LINEA }] }))
    await pulsar("Editar")
    await pulsar("Guardar")
    expect(apagado(boton("Marcar como enviada"))).toBe(true)
    vi.mocked(getPreviewAprobacion).mockRejectedValue(new Error("caído"))
    await act(async () => guardada())
    expect(apagado(boton("Marcar como enviada"))).toBe(false)
  })
})

describe("la comprobación de aprobación no contesta", () => {
  type Fila = { requiere_aprobacion: boolean }
  const colgada = () => {
    let responder!: (fila: Fila) => void
    vi.mocked(getPreviewAprobacion).mockReturnValueOnce(new Promise((resolve) => (responder = resolve)))
    return (fila: Fila) => act(async () => responder(fila))
  }
  const esperar = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))

  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it("a los 12 s se libera como si hubiera fallado, y una respuesta tardía no cambia nada", async () => {
    const responder = colgada()
    montar()
    await esperar(11_999)
    expect(apagado(boton("Marcar como enviada"))).toBe(true)
    await esperar(1)
    expect(apagado(boton("Marcar como enviada"))).toBe(false)
    expect(screen.getByText("Cuando la marques como enviada te diremos si necesita aprobación.")).toBeTruthy()
    await responder({ requiere_aprobacion: true })
    expect(boton("Marcar como enviada")).toBeTruthy()
  })

  it("lo que tarda la de las líneas de antes no cuenta para las de ahora", async () => {
    const deAntes = colgada()
    const { cambiar } = montar()
    await esperar(8000)
    const deAhora = colgada()
    cambiar({ lineas: [{ ...LINEA }] })
    await esperar(8000)
    await deAntes({ requiere_aprobacion: false })
    expect(apagado(boton("Marcar como enviada"))).toBe(true)
    await deAhora({ requiere_aprobacion: true })
    expect(apagado(boton("Pedir aprobación"))).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe("borrar una línea", () => {
  const dialogo = () => within(screen.getByRole("dialog"))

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

  it("guardar dos veces manda una sola petición y no deja cerrar el formulario", async () => {
    let fallar!: () => void
    vi.mocked(updateLinea).mockReturnValue(
      new Promise<never>((_resolve, reject) => (fallar = () => reject(new ApiError(422, "No se pudo.")))),
    )
    montar({ lineas: [LINEA, { ...LINEA, id: "l2", descripcion: "Charla" }] })
    await alDia()
    fireEvent.click(screen.getAllByRole("button", { name: "Editar" })[0])
    const form = boton("Guardar").closest("form")!
    fireEvent.submit(form)
    fireEvent.submit(form)
    expect(updateLinea).toHaveBeenCalledTimes(1)
    await pulsar("Cancelar")
    await pulsar("Editar")
    expect(boton("Guardando…").closest("form")).toBe(form)
    await act(async () => fallar())
    expect(boton("Guardar").closest("form")).toBe(form)
  })

  it("si no se sabe si se guardó, no dice que no: recarga y conserva lo escrito", async () => {
    vi.mocked(updateLinea).mockRejectedValue(new ErrorSinConexion())
    const conCosto = { ...LINEA, proveedor_id: "x", costo_proveedor: 100 }
    const { onChange, cambiar } = montar({ lineas: [conCosto] })
    onChange.mockImplementation(async () => cambiar({ lineas: [{ ...conCosto, costos: [] }] }))
    await pulsar("Editar")
    fireEvent.change(screen.getByLabelText("Costo del proveedor"), { target: { value: "120" } })
    await pulsar("Guardar")
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      "No pudimos confirmar si la línea se guardó. Revisa cómo quedó antes de repetirlo.",
    )
    expect((screen.getByLabelText("Costo del proveedor") as HTMLInputElement).value).toBe("120")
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
