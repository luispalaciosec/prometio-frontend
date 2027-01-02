import { act, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  COTIZACION_GANADA,
  elegirEtapa,
  elegirOpcion,
  enEspera,
  escribir,
  falta,
  montarMover,
  onMovida,
  onRecargar,
  OPORTUNIDAD,
  OTRA,
  pulsar,
  requisitos,
  servidor as servidorBase,
  VENDEDOR,
} from "@/test/mover"
import { sinRegional } from "@/test/regional"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const TITULO = "Crear el contrato de la venta"
const GANADA = { ...OPORTUNIDAD, etapa: "cierre_ganado", contrato_pendiente: true }
const ganar = () => ({ json: GANADA })
/** La venta sigue pendiente mientras una prueba no diga otra cosa. */
const servidor = (rutas: Parameters<typeof servidorBase>[0]) => servidorBase({ "GET /oportunidades/o1": ganar, ...rutas })
const error500 = () => ({ status: 500, json: { detail: "Error interno." } })
const boton = (name: string) => screen.queryByRole("button", { name }) as HTMLButtonElement | null
const dialogo = () => screen.findByRole("dialog", { name: TITULO })
const valor = (campo: string) => (screen.getByLabelText(campo) as HTMLInputElement).value

function llenarFechas() {
  escribir("Inicio", "2027-01-01")
  escribir("Fin", "2027-12-31")
}

beforeEach(() => {
  vi.clearAllMocks()
  sinRegional()
})
afterEach(() => vi.unstubAllGlobals())

describe("al ganar con un contrato pendiente", () => {
  it("abre el contrato relleno con la cotización aprobada: solo lo recurrente, sin impuesto", async () => {
    servidor({
      "PATCH /oportunidades/o1": ganar,
      "GET /empresas": () => ({ json: [{ id: "e1", nombre: "Empresa de prueba" }] }),
      "GET /contactos": () => ({ json: [{ id: "c1", nombre_completo: "Contacto de prueba" }] }),
      "GET /cotizaciones": () => ({
        json: [
          { ...COTIZACION_GANADA, id: "q0", estado: "rechazada", created_at: "2026-03-01T00:00:00Z" },
          { ...COTIZACION_GANADA, id: "q9", contrato_recurrente_id: "k", created_at: "2026-04-01T00:00:00Z" },
          COTIZACION_GANADA,
        ],
      }),
    })
    montarMover()
    await elegirEtapa("Cliente")
    const abierto = await dialogo()
    expect(within(abierto).getByText("Empresa de prueba")).toBeTruthy()
    expect(screen.getByRole("combobox", { name: "Contacto" }).textContent).toBe("Contacto de prueba")
    expect(screen.getByRole("combobox", { name: "Oportunidad" }).textContent).toBe("Venta de prueba")
    expect(valor("Nombre del contrato")).toBe("Venta de prueba")
    expect(screen.getAllByLabelText("Descripción")).toHaveLength(1)
    expect(valor("Descripción")).toBe("Soporte de prueba")
    expect(valor("Subtotal mensual")).toBe("301")
  })

  it("sin cotización aprobada usa los servicios de la venta y deja el monto vacío", async () => {
    servidor({ "PATCH /oportunidades/o1": () => ({ json: { ...GANADA, servicios_ids: ["s2", "s1"] } }) })
    montarMover()
    await elegirEtapa("Cliente")
    await dialogo()
    expect(screen.getAllByLabelText("Descripción")).toHaveLength(1)
    expect(valor("Descripción")).toBe("Soporte")
    expect(valor("Subtotal mensual")).toBe("")
  })

  it("si las cotizaciones no cargan, igual lo ofrece", async () => {
    servidor({
      "PATCH /oportunidades/o1": ganar,
      "GET /cotizaciones": () => ({ status: 500, json: { detail: "Error interno." } }),
    })
    montarMover()
    await elegirEtapa("Cliente")
    expect(await dialogo()).toBeTruthy()
  })

  it.each([undefined, false])("con contrato_pendiente = %s no pregunta nada", async (contrato_pendiente) => {
    const s = servidor({ "PATCH /oportunidades/o1": () => ({ json: { ...GANADA, contrato_pendiente } }) })
    montarMover()
    await elegirEtapa("Cliente")
    await waitFor(() => expect(onMovida).toHaveBeenCalled())
    await act(async () => {})
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(s.de("GET", "/cotizaciones")).toHaveLength(0)
  })

  it("a quien el servidor no dejaría crear el contrato no se le ofrece", async () => {
    servidor({ "PATCH /oportunidades/o1": () => ({ json: { ...GANADA, ejecutivo_id: "otra" } }) })
    montarMover({ perfil: VENDEDOR })
    await elegirEtapa("Cliente")
    await waitFor(() => expect(onMovida).toHaveBeenCalled())
    await act(async () => {})
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("«Después» y Escape cierran sin llamar a nada y devuelven el foco", async () => {
    const s = servidor({ "PATCH /oportunidades/o1": ganar })
    montarMover()
    for (const salir of [
      () => pulsar("Después"),
      () => act(async () => void fireEvent.keyDown(document.activeElement!, { key: "Escape" })),
    ]) {
      await elegirEtapa("Cliente")
      await dialogo()
      const antes = s.llamadas.filter((l) => l.metodo !== "GET").length
      await salir()
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
      expect(s.llamadas.filter((l) => l.metodo !== "GET")).toHaveLength(antes)
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Mover" })))
    }
  })

  it("«Es un pago único» lo guarda y la venta deja de estar pendiente", async () => {
    const s = servidor({
      "PATCH /oportunidades/o1": ganar,
      "POST /oportunidades/o1/sin-contrato": () => ({ json: { ...GANADA, contrato_pendiente: false } }),
    })
    montarMover()
    await elegirEtapa("Cliente")
    await dialogo()
    await pulsar("Es un pago único")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(s.de("POST", "/oportunidades/o1/sin-contrato")).toHaveLength(1)
    expect(onMovida).toHaveBeenLastCalledWith(expect.objectContaining({ contrato_pendiente: false }))
    expect(toast.success).toHaveBeenLastCalledWith("«Venta de prueba» quedó como pago único.")
  })

  it("si otra persona ya lo resolvió, cierra y lo dice", async () => {
    servidor({
      "PATCH /oportunidades/o1": ganar,
      "POST /oportunidades/o1/sin-contrato": () => ({
        status: 409,
        json: { detail: "Esta venta no tiene un contrato pendiente." },
      }),
    })
    montarMover()
    await elegirEtapa("Cliente")
    await dialogo()
    await pulsar("Es un pago único")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(toast.error).toHaveBeenCalledWith("Esta venta no tiene un contrato pendiente.")
  })

  async function intentarCrear(rutas: Parameters<typeof servidorBase>[0]) {
    const s = servidor({
      "PATCH /oportunidades/o1": ganar,
      "GET /cotizaciones": () => ({ json: [COTIZACION_GANADA] }),
      ...rutas,
    })
    montarMover()
    await elegirEtapa("Cliente")
    await dialogo()
    llenarFechas()
    escribir("Nombre del contrato", "Soporte 2027")
    await pulsar("Crear contrato")
    return s
  }

  it.each([
    ["un 4xx, sin comprobar nada", { status: 422, json: { detail: "La fecha no vale." } }, "La fecha no vale.", 1],
    ["un 500, tras comprobar que no existe", error500(), "Error interno.", 2],
  ])("si crear falla con %s, lo dice, conserva lo escrito y deja reintentar", async (_, respuesta, texto, consultas) => {
    let falla = true
    const s = await intentarCrear({
      "POST /contratos-recurrentes": () => (falla ? respuesta : { json: { id: "k1" } }),
      // Los de otra venta no cuentan.
      "GET /contratos-recurrentes": () => ({ json: [{ id: "k0", oportunidad_id: "o9", activo: true }] }),
    })
    const alerta = await screen.findByRole("alert")
    expect(alerta.textContent).toContain("La venta sigue ganada")
    expect(alerta.textContent).toContain(texto)
    expect(s.de("GET", "/contratos-recurrentes")).toHaveLength(consultas)
    expect(valor("Nombre del contrato")).toBe("Soporte 2027")
    expect(valor("Inicio")).toBe("2027-01-01")

    falla = false
    await pulsar("Crear contrato")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(s.de("POST", "/contratos-recurrentes")[1].cuerpo).toMatchObject({
      empresa_id: "e1",
      contacto_id: "c1",
      oportunidad_id: "o1",
      lineas: [{ servicio_id: "s1", descripcion: "Soporte de prueba", monto_mensual: 301 }],
    })
    expect(onMovida).toHaveBeenLastCalledWith(expect.objectContaining({ id: "o1", contrato_pendiente: false }))
  })

  it.each([
    ["hay un contrato activo de esa venta", true, [{ id: "k1", oportunidad_id: "o1", activo: true }], "ya tiene un contrato activo"],
    ["la venta ya no está pendiente", false, [], "ya no espera un contrato"],
  ])("si un 500 llegó con el contrato creado (%s), cierra, avisa y recarga", async (_, contrato_pendiente, contratos, aviso) => {
    let intentado = false
    const s = await intentarCrear({
      "POST /contratos-recurrentes": () => {
        intentado = true
        return error500()
      },
      "GET /oportunidades/o1": () => ({ json: { ...GANADA, contrato_pendiente: intentado ? contrato_pendiente : true } }),
      "GET /contratos-recurrentes": () => ({ json: intentado ? contratos : [] }),
    })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(toast.success).toHaveBeenLastCalledWith(expect.stringContaining(aviso))
    expect(onRecargar).toHaveBeenCalled()
    expect(s.de("POST", "/contratos-recurrentes")).toHaveLength(1)
  })

  it("si crear responde bien pero no se entiende, comprueba antes de decir que no se guardó", async () => {
    let intentado = false
    const s = await intentarCrear({
      "POST /contratos-recurrentes": () => {
        intentado = true
        // Sin cuerpo: un 201 que no se puede leer.
        return { status: 201, json: undefined }
      },
      "GET /contratos-recurrentes": () => ({ json: intentado ? [{ id: "k1", oportunidad_id: "o1", activo: true }] : [] }),
    })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(toast.success).toHaveBeenLastCalledWith(expect.stringContaining("ya tiene un contrato activo"))
    expect(s.de("POST", "/contratos-recurrentes")).toHaveLength(1)
  })

  it("tras un corte de red sin poder comprobar, no deja crear otro hasta aclararlo", async () => {
    let caida = false
    const s = await intentarCrear({
      "POST /contratos-recurrentes": () => {
        caida = true
        throw new TypeError("Failed to fetch")
      },
      "GET /contratos-recurrentes": () => (caida ? error500() : { json: [] }),
    })
    const alerta = await screen.findByRole("alert")
    expect(alerta.textContent).toContain(
      "No pudimos confirmar si se guardó. Revisa Contratos antes de intentarlo de nuevo.",
    )
    expect(boton("Crear contrato")!.disabled).toBe(true)
    // Enter en un campo tampoco lo envía.
    await act(async () => void fireEvent.submit(screen.getByLabelText("Inicio").closest("form")!))
    expect(s.de("POST", "/contratos-recurrentes")).toHaveLength(1)

    await pulsar("Comprobar otra vez")
    expect(boton("Crear contrato")!.disabled).toBe(true)
    caida = false
    await pulsar("Comprobar otra vez")
    await waitFor(() => expect(boton("Crear contrato")!.disabled).toBe(false))
    expect(boton("Comprobar otra vez")).toBeNull()
    expect(valor("Nombre del contrato")).toBe("Soporte 2027")
  })

  it("al abrirlo de nuevo sin poder comprobar tampoco deja crear", async () => {
    servidor({ "PATCH /oportunidades/o1": ganar, "GET /contratos-recurrentes": error500 })
    montarMover()
    await elegirEtapa("Cliente")
    await dialogo()
    expect(screen.getByRole("alert").textContent).toContain("No pudimos comprobar si esta venta ya tiene contrato.")
    expect(boton("Crear contrato")!.disabled).toBe(true)
  })

  it("sin poder comprobar, un pago único rechazado no desbloquea «Crear contrato»", async () => {
    servidor({
      "PATCH /oportunidades/o1": ganar,
      "GET /contratos-recurrentes": error500,
      "POST /oportunidades/o1/sin-contrato": () => ({ status: 403, json: { detail: "No tienes permiso." } }),
    })
    montarMover()
    await elegirEtapa("Cliente")
    await dialogo()
    await pulsar("Es un pago único")
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No tienes permiso."))
    expect(boton("Crear contrato")!.disabled).toBe(true)
    expect(boton("Comprobar otra vez")).toBeTruthy()
  })

  it("un pago único que falla con 500 pero quedó guardado cierra y avisa", async () => {
    let guardado = false
    servidor({
      "PATCH /oportunidades/o1": ganar,
      "GET /oportunidades/o1": () => ({ json: { ...GANADA, contrato_pendiente: !guardado } }),
      "POST /oportunidades/o1/sin-contrato": () => {
        guardado = true
        return error500()
      },
    })
    montarMover()
    await elegirEtapa("Cliente")
    await dialogo()
    await pulsar("Es un pago único")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(toast.success).toHaveBeenLastCalledWith("«Venta de prueba» ya no espera un contrato.")
  })

  it("no ofrece nada si la venta ya no está pendiente", async () => {
    servidor({
      "PATCH /oportunidades/o1": ganar,
      "GET /oportunidades/o1": () => ({ json: { ...GANADA, contrato_pendiente: false } }),
    })
    montarMover()
    await elegirEtapa("Cliente")
    await waitFor(() => expect(onRecargar).toHaveBeenCalled())
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("no dice «ahora está en…» si ofrece el contrato; si no lo ofrece, sí", async () => {
    let contrato_pendiente = true
    servidor({ "PATCH /oportunidades/o1": () => ({ json: { ...GANADA, contrato_pendiente } }) })
    montarMover()
    await elegirEtapa("Cliente")
    await dialogo()
    expect(toast.success).not.toHaveBeenCalled()
    await pulsar("Después")
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Mover" })))
    contrato_pendiente = false
    await elegirEtapa("Cliente")
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("«Venta de prueba» ahora está en Cliente."))
  })

  it("al aparecer el error, el pie queda a la vista", async () => {
    const ver = vi.spyOn(Element.prototype, "scrollIntoView")
    await intentarCrear({ "POST /contratos-recurrentes": error500 })
    await screen.findByRole("alert")
    expect(ver.mock.contexts.some((el) => (el as Element).textContent?.includes("Es un pago único"))).toBe(true)
    ver.mockRestore()
  })

  it("dice de dónde sale el monto y avisa de otra cotización aprobada con servicios recurrentes", async () => {
    servidor({
      "PATCH /oportunidades/o1": ganar,
      "GET /cotizaciones": () => ({
        json: [COTIZACION_GANADA, { ...COTIZACION_GANADA, id: "q2", numero: "COT-2", created_at: "2026-01-01T00:00:00Z" }],
      }),
    })
    montarMover()
    await elegirEtapa("Cliente")
    const abierto = await dialogo()
    const campo = screen.getByLabelText("Subtotal mensual")
    const origen = "2 × $150,50 en COT-1. Revisa que sea lo que se cobra cada mes."
    expect(within(abierto).getByText(origen).id).toBe(campo.getAttribute("aria-describedby"))
    expect(within(abierto).getByText(/^COT-2 también tiene servicios recurrentes/)).toBeTruthy()
  })

  it("espera a que se cierre el diálogo de otra venta: nunca hay dos", async () => {
    const a = enEspera()
    servidor({
      "PATCH /oportunidades/o1": () => a.respuesta,
      "GET /oportunidades/o2/requisitos": requisitos([falta("valor", "Valor estimado")]),
    })
    montarMover({ otras: [OTRA] })
    await elegirEtapa("Cliente")
    await elegirEtapa("Demo", "Mover Otra venta")
    await screen.findByRole("dialog", { name: "Antes de pasar a Demo" })
    await a.llega({ json: GANADA })
    await act(async () => {})
    expect(screen.getAllByRole("dialog", { hidden: true })).toHaveLength(1)
    await pulsar("Cancelar")
    expect(await dialogo()).toBeTruthy()
    expect(screen.getAllByRole("dialog", { hidden: true })).toHaveLength(1)
  })

  describe("de una persona, con el interruptor apagado", () => {
    const DE_PERSONA = { ...GANADA, nombre: null, empresa_id: null }
    const guardada = () => ({ json: DE_PERSONA })
    const rutas = { "PATCH /oportunidades/o1": guardada, "GET /oportunidades/o1": guardada }

    it("llega con el contacto y el nombre puestos y se guarda sin empresa", async () => {
      const s = servidor({ ...rutas, "POST /contratos-recurrentes": () => ({ status: 201, json: { id: "k1" } }) })
      montarMover()
      await elegirEtapa("Cliente")
      await dialogo()
      expect(screen.queryByLabelText(/Empresa/)).toBeNull()
      const contacto = screen.getByRole("combobox", { name: "Contacto" }) as HTMLButtonElement
      expect(contacto.textContent).toBe("Contacto de prueba")
      expect(contacto.disabled).toBe(true)
      expect(valor("Nombre del contrato")).toBe("Contacto de prueba")
      llenarFechas()
      escribir("Descripción", "Plan mensual")
      escribir("Subtotal mensual", "100")
      await elegirOpcion("Categoría", "Categoría de prueba")
      await pulsar("Crear contrato")
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
      expect(s.de("POST", "/contratos-recurrentes")[0].cuerpo).toMatchObject({
        empresa_id: null,
        contacto_id: "c1",
        oportunidad_id: "o1",
        nombre: "Contacto de prueba",
      })
    })

    it("reconoce su contrato entre los de otros clientes, y el de otra venta no cuenta", async () => {
      let contratos = [{ id: "k9", oportunidad_id: "o9" }]
      servidor({
        ...rutas,
        // Acotado a la persona: nunca los contratos de todos los clientes.
        "GET /contratos-recurrentes": (_, q) => ({ json: q.get("q") === "Contacto de prueba" ? contratos : [] }),
      })
      montarMover()
      await elegirEtapa("Cliente")
      await dialogo()
      await pulsar("Después")
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Mover" })))
      contratos = [...contratos, { id: "k1", oportunidad_id: "o1" }]
      await elegirEtapa("Cliente")
      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith("«Contacto de prueba» ya tiene un contrato activo."),
      )
      expect(screen.queryByRole("dialog")).toBeNull()
    })
  })
})
