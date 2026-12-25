import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  elegirEtapa,
  elegirOpcion,
  escribir,
  falta,
  montarMover,
  movida,
  onMovida,
  onRecargar,
  OPORTUNIDAD,
  pulsar,
  requisitos,
  servidor,
  SUPERVISOR,
} from "@/test/mover"
import { sinRegional } from "@/test/regional"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const REQ = "GET /oportunidades/o1/requisitos"
const PATCH = "PATCH /oportunidades/o1"
const dialogo = () => screen.queryByRole("dialog")
const VALOR = falta("valor", "Valor estimado")
const ACTIVIDAD = falta("proxima_actividad", "Próxima actividad", { tipo: "actividad" })
const bloquea = <T extends object>(f: T) => ({ ...f, nivel: "bloquea" as const })

beforeEach(() => {
  vi.clearAllMocks()
  sinRegional()
})
afterEach(() => vi.unstubAllGlobals())

describe("mover hacia adelante", () => {
  it.each([
    ["sin faltantes", []],
    ["si solo avisa la próxima actividad", [ACTIVIDAD]],
  ])("%s se mueve sin preguntar", async (_, faltantes) => {
    const s = servidor({ [REQ]: requisitos(faltantes), [PATCH]: movida })
    montarMover()
    await elegirEtapa("Demo")
    await waitFor(() => expect(onMovida).toHaveBeenCalledWith(expect.objectContaining({ etapa: "demo" })))
    expect(dialogo()).toBeNull()
    expect(s.de("PATCH", "/oportunidades/o1")[0].cuerpo).toEqual({ etapa: "demo" })
  })

  it("con el servidor anterior (404) se mueve como hoy", async () => {
    servidor({ [REQ]: () => ({ status: 404, json: { detail: "Not Found" } }), [PATCH]: movida })
    montarMover()
    await elegirEtapa("Demo")
    await waitFor(() => expect(onMovida).toHaveBeenCalled())
    expect(toast.error).not.toHaveBeenCalled()
  })

  it.each([500, 503, 422])("si la consulta falla (%i) mueve igual: el servidor vuelve a validar", async (status) => {
    servidor({ [REQ]: () => ({ status, json: { detail: "Intenta de nuevo." } }), [PATCH]: movida })
    montarMover()
    await elegirEtapa("Demo")
    await waitFor(() => expect(onMovida).toHaveBeenCalled())
    expect(toast.error).not.toHaveBeenCalled()
  })

  it.each([401, 403])("si la consulta falla por permiso o sesión (%i), no se mueve y se dice", async (status) => {
    const s = servidor({ [REQ]: () => ({ status, json: { detail: "No tienes acceso." } }), [PATCH]: movida })
    montarMover()
    await elegirEtapa("Demo")
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No tienes acceso."))
    expect(s.de("PATCH", "/oportunidades/o1")).toHaveLength(0)
  })

  it.each([
    [{ detail: "Solo un supervisor puede hacer esto." }, "Solo un supervisor puede hacer esto."],
    [{}, "No tienes acceso a esta oportunidad."],
  ])("un 403 al mover muestra el texto del servidor, o uno claro (%j)", async (json, texto) => {
    servidor({ [REQ]: requisitos([]), [PATCH]: () => ({ status: 403, json }) })
    montarMover()
    await elegirEtapa("Demo")
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(texto))
  })

  it.each([
    ["retroceder", { ...OPORTUNIDAD, etapa: "demo" }, "Inicio", "inicio"],
    ["reabrir", { ...OPORTUNIDAD, etapa: "cierre_perdido" }, "Demo", "demo"],
    ["ganar", OPORTUNIDAD, "Cliente", "cierre_ganado"],
  ])("%s nunca pregunta", async (_, oportunidad, nombre, codigo) => {
    const s = servidor({ [REQ]: requisitos([VALOR]), [PATCH]: movida })
    montarMover({ oportunidad })
    await elegirEtapa(nombre)
    await waitFor(() => expect(onMovida).toHaveBeenCalledWith(expect.objectContaining({ etapa: codigo })))
    expect(s.de("GET", "/oportunidades/o1/requisitos")).toHaveLength(0)
    expect(dialogo()).toBeNull()
  })
})

describe("diálogo que avisa", () => {
  it("muestra lo que falta, también la próxima actividad, y deja avanzar sin completar", async () => {
    const s = servidor({ [REQ]: requisitos([VALOR, ACTIVIDAD]), [PATCH]: movida })
    montarMover()
    await elegirEtapa("Demo")
    await screen.findByRole("dialog", { name: "Antes de pasar a Demo" })
    expect(screen.getByLabelText("Valor estimado")).toBeTruthy()
    expect(screen.getByLabelText(/^Fecha y hora/)).toBeTruthy()

    await pulsar("Avanzar sin completar")
    await waitFor(() => expect(dialogo()).toBeNull())
    expect(s.de("PATCH", "/oportunidades/o1")[0].cuerpo).toEqual({ etapa: "demo" })
    expect(toast.success).toHaveBeenCalledWith("«Venta de prueba» ahora está en Demo.")
  })

  it("guarda valor, categoría, contacto, campos y actividad, y avanza", async () => {
    const campo = (clave: string, etiqueta: string, tipo: string, opciones: string[] = []) => ({
      id: clave, clave, etiqueta, tipo, opciones, orden: 1, activo: true,
    })
    const s = servidor({
      [REQ]: requisitos([
        VALOR,
        falta("servicio", "Servicio o categoría"),
        falta("correo", "Correo"),
        falta("telefono", "Teléfono"),
        falta("campo:dolor", "Qué le duele"),
        falta("campo:cupo", "Cupo"),
        falta("campo:urgencia", "Urgencia"),
        falta("campo:limite", "Fecha límite"),
        ACTIVIDAD,
      ]),
      "GET /config/campos-oportunidad": () => ({
        json: [
          campo("dolor", "Qué le duele", "texto"),
          campo("cupo", "Cupo", "numero"),
          campo("urgencia", "Urgencia", "lista", ["Alta", "Baja"]),
          campo("limite", "Fecha límite", "fecha"),
        ],
      }),
      [PATCH]: movida,
    })
    montarMover()
    await elegirEtapa("Demo")
    await screen.findByRole("dialog")
    escribir("Valor estimado", "1.500,50")
    await pulsar("Categoría de prueba")
    escribir("Correo", " persona@ejemplo.test ")
    escribir("Teléfono", "099 000 0000")
    escribir("Qué le duele", "Pierde tiempo")
    escribir("Cupo", "12,5")
    await elegirOpcion("Urgencia", "Alta")
    escribir("Fecha límite", "2030-02-01")
    escribir(/^Fecha y hora/, "2099-01-01T10:00")
    await pulsar("Guardar y avanzar")

    await waitFor(() => expect(onMovida).toHaveBeenCalled())
    expect(s.de("PATCH", "/contactos/c1")[0].cuerpo).toEqual({
      email_trabajo: "persona@ejemplo.test",
      telefono_movil: "099 000 0000",
    })
    expect(s.de("POST", "/actividades")[0].cuerpo).toMatchObject({
      tipo: "llamada",
      oportunidad_id: "o1",
      contacto_id: "c1",
      programada_para: new Date("2099-01-01T10:00").toISOString(),
      reportada_en: null,
    })
    expect(s.de("PATCH", "/oportunidades/o1")[0].cuerpo).toEqual({
      etapa: "demo",
      valor_referencial: 1500.5,
      categoria_interes_id: "cat1",
      propiedades_custom: { dolor: "Pierde tiempo", cupo: 12.5, urgencia: "Alta", limite: "2030-02-01" },
    })
  })

  it("«Guardar y avanzar» sin nada escrito no avanza: dice qué hacer", async () => {
    const s = servidor({ [REQ]: requisitos([VALOR]), [PATCH]: movida })
    montarMover()
    await elegirEtapa("Demo")
    await screen.findByRole("dialog")
    await pulsar("Guardar y avanzar")
    expect(screen.getByRole("alert").textContent).toContain("Completa al menos un dato")
    expect(s.de("PATCH", "/oportunidades/o1")).toHaveLength(0)
  })

  it("una actividad en el pasado no cuenta como próximo paso", async () => {
    const s = servidor({ [REQ]: requisitos([VALOR, ACTIVIDAD]), [PATCH]: movida })
    montarMover()
    await elegirEtapa("Demo")
    await screen.findByRole("dialog")
    escribir(/^Fecha y hora/, "2020-01-01T10:00")
    await pulsar("Guardar y avanzar")
    expect(screen.getByLabelText(/^Fecha y hora/).getAttribute("aria-invalid")).toBe("true")
    expect(s.de("POST", "/actividades")).toHaveLength(0)
  })

  it("una fecha a medio escribir es un error: no avanza sin agendar", async () => {
    const s = servidor({ [REQ]: requisitos([VALOR, ACTIVIDAD]), [PATCH]: movida })
    montarMover()
    await elegirEtapa("Demo")
    await screen.findByRole("dialog")
    escribir("Valor estimado", "900")
    // jsdom no tiene fechas a medias: el navegador deja el valor vacío y marca `badInput`.
    Object.defineProperty(screen.getByLabelText(/^Fecha y hora/), "validity", { value: { badInput: true } })
    await pulsar("Guardar y avanzar")
    expect(screen.getByLabelText(/^Fecha y hora/).getAttribute("aria-invalid")).toBe("true")
    expect(s.de("PATCH", "/oportunidades/o1")).toHaveLength(0)
  })

  it("una clave desconocida se muestra con el texto del servidor, sin romper", async () => {
    servidor({ [REQ]: requisitos([falta("contrato_firmado", "Contrato firmado", { tipo: "otro" })]), [PATCH]: movida })
    montarMover()
    await elegirEtapa("Demo")
    await screen.findByText("Contrato firmado")
    expect(screen.queryByRole("button", { name: "Guardar y avanzar" })).toBeNull()
    await pulsar("Avanzar sin completar")
    await waitFor(() => expect(onMovida).toHaveBeenCalled())
  })
})

describe("diálogo que bloquea", () => {
  it("un vendedor tiene que completarlo: el error queda en el campo y no hay otra salida", async () => {
    const s = servidor({ [REQ]: requisitos([bloquea(VALOR), falta("correo", "Correo")]), [PATCH]: movida })
    montarMover()
    await elegirEtapa("Demo")
    await screen.findByRole("dialog")
    expect(screen.queryByRole("button", { name: "Avanzar sin completar" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Avanzar de todos modos" })).toBeNull()

    await pulsar("Guardar y avanzar")
    const valor = screen.getByLabelText("Valor estimado")
    expect(valor.getAttribute("aria-invalid")).toBe("true")
    expect(document.activeElement).toBe(valor)
    expect(s.de("PATCH", "/oportunidades/o1")).toHaveLength(0)

    escribir("Valor estimado", "0")
    await pulsar("Guardar y avanzar")
    expect(s.de("PATCH", "/oportunidades/o1")).toHaveLength(0)
    escribir("Valor estimado", "900")
    await pulsar("Guardar y avanzar")
    await waitFor(() => expect(onMovida).toHaveBeenCalled())
    expect(s.de("PATCH", "/contactos/c1")).toHaveLength(0)
  })

  it("reunión y cotización explican qué falta y enlazan a la ficha", async () => {
    servidor({
      [REQ]: requisitos([
        bloquea(falta("reunion_realizada", "Reunión realizada")),
        bloquea(falta("cotizacion_enviada", "Cotización enviada")),
      ]),
    })
    montarMover()
    await elegirEtapa("Demo")
    const d = within(await screen.findByRole("dialog"))
    expect(d.getByText(/visita o una videollamada/)).toBeTruthy()
    expect(d.getByText(/Envía una cotización/)).toBeTruthy()
    expect(d.getByRole("link", { name: "Abrir la ficha" }).getAttribute("href")).toBe("/pipeline/o1")
    expect(d.queryByRole("button", { name: "Guardar y avanzar" })).toBeNull()
  })

  it("en la propia ficha no ofrece abrirla", async () => {
    servidor({ [REQ]: requisitos([bloquea(falta("reunion_realizada", "Reunión realizada"))]) })
    montarMover({ ruta: "/pipeline/o1" })
    await elegirEtapa("Demo")
    await screen.findByText(/visita o una videollamada/)
    expect(screen.queryByRole("link", { name: "Abrir la ficha" })).toBeNull()
  })

  it("supervisor o administrativo: «Avanzar de todos modos» exige un motivo", async () => {
    const s = servidor({
      [REQ]: requisitos([bloquea(falta("reunion_realizada", "Reunión realizada"))], true),
      [PATCH]: movida,
    })
    montarMover({ perfil: SUPERVISOR })
    await elegirEtapa("Demo")
    await screen.findByRole("dialog")
    await pulsar("Avanzar de todos modos")
    await pulsar("Avanzar de todos modos")
    expect(screen.getByLabelText("Motivo").getAttribute("aria-invalid")).toBe("true")
    expect(s.de("PATCH", "/oportunidades/o1")).toHaveLength(0)

    escribir("Motivo", "  Reunión en persona  ")
    await pulsar("Avanzar de todos modos")
    await waitFor(() => expect(onMovida).toHaveBeenCalled())
    expect(s.de("PATCH", "/oportunidades/o1")[0].cuerpo).toEqual({
      etapa: "demo",
      motivo_excepcion: "Reunión en persona",
    })
  })
})

describe("cuando mover falla", () => {
  const error422 = { status: 422, json: { detail: { mensaje: "Falta completar.", faltantes: [bloquea(VALOR)] } } }

  it("un 422 con faltantes abre el mismo diálogo", async () => {
    servidor({ [REQ]: requisitos([]), [PATCH]: () => error422 })
    montarMover({ perfil: SUPERVISOR })
    await elegirEtapa("Demo")
    await screen.findByRole("dialog", { name: "Antes de pasar a Demo" })
    expect(screen.getByLabelText("Valor estimado")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Avanzar de todos modos" })).toBeTruthy()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("un 422 de texto se muestra como hoy", async () => {
    servidor({ [REQ]: requisitos([]), [PATCH]: () => ({ status: 422, json: { detail: "Esa etapa ya no existe." } }) })
    montarMover()
    await elegirEtapa("Demo")
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Esa etapa ya no existe."))
    expect(dialogo()).toBeNull()
    expect(onRecargar).toHaveBeenCalled()
  })

  it("dice qué quedó guardado, y repetir no crea otra actividad ni repite el contacto", async () => {
    let falla = true
    const s = servidor({
      [REQ]: requisitos([falta("correo", "Correo"), ACTIVIDAD]),
      [PATCH]: (cuerpo) => (falla ? { status: 500, json: { detail: "Error interno." } } : movida(cuerpo)),
    })
    montarMover()
    await elegirEtapa("Demo")
    await screen.findByRole("dialog")
    escribir("Correo", "persona@ejemplo.test")
    escribir(/^Fecha y hora/, "2099-01-01T10:00")
    await pulsar("Guardar y avanzar")
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toBe(
        "Quedó guardado: el correo y la próxima actividad. La oportunidad no se movió: Error interno.",
      ),
    )

    falla = false
    await pulsar("Guardar y avanzar")
    await waitFor(() => expect(onMovida).toHaveBeenCalled())
    expect(s.de("POST", "/actividades")).toHaveLength(1)
    expect(s.de("PATCH", "/contactos/c1")).toHaveLength(1)
  })

  it("si falla la actividad, no se intenta mover", async () => {
    const s = servidor({
      [REQ]: requisitos([falta("correo", "Correo"), ACTIVIDAD]),
      "POST /actividades": () => ({ status: 500, json: { detail: "Error interno." } }),
      [PATCH]: movida,
    })
    montarMover()
    await elegirEtapa("Demo")
    await screen.findByRole("dialog")
    escribir("Correo", "persona@ejemplo.test")
    escribir(/^Fecha y hora/, "2099-01-01T10:00")
    await pulsar("Guardar y avanzar")
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Quedó guardado: el correo."))
    expect(s.de("PATCH", "/oportunidades/o1")).toHaveLength(0)
  })

  it("409: cierra, avisa que otra persona la movió, con lo guardado, y recarga", async () => {
    servidor({
      [REQ]: requisitos([falta("correo", "Correo")]),
      [PATCH]: () => ({ status: 409, json: { detail: "Otra persona la movió." } }),
    })
    montarMover()
    await elegirEtapa("Demo")
    await screen.findByRole("dialog")
    escribir("Correo", "persona@ejemplo.test")
    await pulsar("Guardar y avanzar")
    await waitFor(() => expect(dialogo()).toBeNull())
    expect(toast.error).toHaveBeenCalledWith(
      "Quedó guardado: el correo. La oportunidad no se movió: Otra persona la movió.",
    )
    expect(onRecargar).toHaveBeenCalled()
  })

  it("un 422 con faltantes nuevos conserva y reenvía lo escrito, y pide el campo propio que no conocía", async () => {
    let definiciones = 0
    let intentos = 0
    const s = servidor({
      [REQ]: requisitos([VALOR]),
      "GET /config/campos-oportunidad": () => {
        definiciones += 1
        return {
          json: [{ id: "f", clave: "dolor", etiqueta: "Qué le duele", tipo: "texto", opciones: [], orden: 1, activo: true }],
        }
      },
      [PATCH]: (cuerpo) => {
        intentos += 1
        return intentos === 1
          ? {
              status: 422,
              json: { detail: { mensaje: "Falta completar.", faltantes: [bloquea(falta("campo:dolor", "Qué le duele"))] } },
            }
          : movida(cuerpo)
      },
    })
    montarMover()
    await elegirEtapa("Demo")
    await screen.findByRole("dialog")
    escribir("Valor estimado", "900")
    await pulsar("Guardar y avanzar")
    fireEvent.change(await screen.findByLabelText("Qué le duele"), { target: { value: "Pierde tiempo" } })
    expect(definiciones).toBe(1)
    expect(screen.getByLabelText(/^Valor estimado/)).toHaveProperty("value", "900")
    await pulsar("Guardar y avanzar")
    await waitFor(() => expect(onMovida).toHaveBeenCalled())
    expect(s.de("PATCH", "/oportunidades/o1")[1].cuerpo).toEqual({
      etapa: "demo",
      valor_referencial: 900,
      propiedades_custom: { dolor: "Pierde tiempo" },
    })
  })

  it("al cancelar devuelve el foco a «Mover a…»", async () => {
    servidor({ [REQ]: requisitos([VALOR]) })
    montarMover()
    await elegirEtapa("Demo")
    await screen.findByRole("dialog")
    await pulsar("Cancelar")
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Mover" })))
  })
})
