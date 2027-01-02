import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter, useLocation } from "react-router-dom"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ECUADOR, setRegional } from "@/lib/regional-store"
import { CalendarioPage } from "@/pages/CalendarioPage"
import { useAuthStore } from "@/store/auth-store"
import { elegirContacto, rutaContactos } from "@/test/contactos"
import { escribir, OPORTUNIDAD, pulsar, servidor, SUPERVISOR, VENDEDOR } from "@/test/mover"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never

// 23:00 del martes 10 en Tokio: aquí y en la integración continua todavía es otra hora del 10.
const AHORA = "2026-03-10T14:00:00Z"
const actividad = (id: string, fecha: string, extra: object = {}) => ({
  tipo: "actividad", fecha, actividad_id: id, tipo_actividad: "llamada", reportada: false, oportunidad_id: null,
  contacto_id: `c-${id}`, contacto_nombre: `Persona ${id}`, contacto_telefono: "0991234567", ...extra,
})
const vence = (fecha: string) => ({
  tipo: "vencimiento_cotizacion", fecha, cotizacion_id: "q", numero: "COT-1", total: 100, oportunidad_id: "o1", cliente_nombre: "Pablo Cruz",
})
const sinRed = () => {
  throw new TypeError("Failed to fetch")
}

let pedidos: string[]
let escritorio: boolean
const Testigo = () => {
  const { pathname, search } = useLocation()
  return <p data-testid="direccion">{pathname + search}</p>
}
const direccion = () => screen.getByTestId("direccion").textContent

function montar(eventos: () => unknown[], { ruta = "/agenda/calendario", rutas = {} as Parameters<typeof servidor>[0] } = {}) {
  const s = servidor({
    "GET /calendario": (_, q) => {
      pedidos.push(String(q))
      return { json: { eventos: eventos() } }
    },
    "GET /contactos": rutaContactos([{ id: "c1", nombre_completo: "Inés Paz" }] as never),
    "GET /google/estado-calendar": () => ({ json: { conectado: false } }),
    ...rutas,
  })
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <CalendarioPage />
      <Testigo />
    </MemoryRouter>,
  )
  return s
}
const dia = (nombre: RegExp) => screen.findByRole("region", { name: nombre })
const valor = (campo: string | RegExp) => (screen.getByLabelText(campo) as HTMLInputElement).value

beforeEach(() => {
  vi.clearAllMocks()
  pedidos = []
  escritorio = true
  vi.stubGlobal("matchMedia", () => ({ matches: escritorio }))
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(AHORA) })
  setRegional({ ...ECUADOR, zona_horaria: "Asia/Tokyo" })
  useAuthStore.setState({ perfil: VENDEDOR })
})
afterEach(() => {
  vi.useRealTimers()
  setRegional(ECUADOR)
  vi.unstubAllGlobals()
})

describe("qué se ve", () => {
  it("en el teléfono abre en el día de la empresa, y solo pide el calendario", async () => {
    escritorio = false
    const s = montar(() => [actividad("a", "2026-03-10T01:00:00Z")])
    expect(await screen.findByText("Llama a Persona a")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Día" }).getAttribute("aria-pressed")).toBe("true")
    expect(screen.getByRole("heading", { level: 2, name: "Hoy, martes 10 de marzo" })).toBeTruthy()
    expect(pedidos).toEqual(["desde=2026-03-10&hasta=2026-03-10"])
    expect(s.llamadas).toHaveLength(1)
    expect(direccion()).toBe("/agenda/calendario?vista=dia&fecha=2026-03-10")
  })

  it("la vista y la fecha van en la dirección", async () => {
    montar(() => [], { ruta: "/agenda/calendario?vista=semana&fecha=2026-03-18" })
    await dia(/^Mié 18/)
    expect(pedidos).toEqual(["desde=2026-03-16&hasta=2026-03-22"])
    await pulsar("Semana siguiente")
    expect(direccion()).toBe("/agenda/calendario?vista=semana&fecha=2026-03-25")
    await pulsar("Agenda")
    expect(direccion()).toBe("/agenda/calendario?vista=agenda&fecha=2026-03-25")
    await pulsar("Hoy")
    // También hoy: el enlace compartido abre el mismo día mañana.
    expect(direccion()).toBe("/agenda/calendario?vista=agenda&fecha=2026-03-10")
  })

  it("una vista o una fecha que no existen no rompen nada", async () => {
    montar(() => [], { ruta: "/agenda/calendario?vista=siglo&fecha=2026-02-31" })
    await waitFor(() => expect(pedidos).toEqual(["desde=2026-02-23&hasta=2026-04-05"]))
    expect(screen.getByRole("button", { name: "Mes" }).getAttribute("aria-pressed")).toBe("true")
  })

  it("lo de las 00:30 cae en la columna del día de la empresa, no del navegador", async () => {
    montar(() => [actividad("a", "2026-03-10T15:30:00Z"), vence("2026-03-12")], { ruta: "/?vista=semana" })
    const miercoles = await dia(/^Mié 11/)
    expect(within(miercoles).getByRole("link", { name: /00:30.*Llama a Persona a/ })).toBeTruthy()
    expect(within(await dia(/^Mar 10/)).queryByRole("link")).toBeNull()
    expect(within(await dia(/^Jue 12/)).getByRole("link", { name: /Vence la cotización de Pablo Cruz/ }).getAttribute("href")).toBe("/pipeline/o1")
  })

  it("lo hecho dice cómo fue y ya no se registra", async () => {
    montar(() => [actividad("a", "2026-03-10T01:00:00Z", { reportada: true, tipo_actividad: "visita", resultado: "no_contesto" })], { ruta: "/?vista=dia" })
    expect(await screen.findByText("Visita: Persona a")).toBeTruthy()
    expect(screen.getByText("No asistió")).toBeTruthy()
    expect(screen.queryByRole("button", { name: /^Ya lo hice/ })).toBeNull()
  })

  it("sin teléfono ni contacto no hay botones ni enlace", async () => {
    montar(() => [actividad("a", "2026-03-10T14:30:00Z", { contacto_id: undefined, contacto_telefono: undefined })], { ruta: "/?vista=dia" })
    expect(await screen.findByText("Llama a Persona a")).toBeTruthy()
    expect(screen.queryByRole("link")).toBeNull()
  })

  it("si no se pudo leer, no parece vacío y se puede repetir", async () => {
    let caida = true
    montar(() => (caida ? sinRed() : [actividad("a", AHORA)]), { ruta: "/?vista=dia" })
    await screen.findByText("No se pudo cargar el calendario")
    expect(screen.queryByText(/Nada para este día/)).toBeNull()
    caida = false
    await pulsar("Intentar de nuevo")
    expect(await screen.findByText("Llama a Persona a")).toBeTruthy()
  })
})

describe("agendar", () => {
  it("tocar un día abre el formulario en ese día, y queda a esa hora de la empresa", async () => {
    const s = montar(() => [], { ruta: "/?vista=mes" })
    fireEvent.click(await screen.findByRole("button", { name: "Agendar el jueves 12 de marzo" }))
    expect(valor("Día")).toBe("2026-03-12")
    await elegirContacto("Inés Paz")
    fireEvent.click(screen.getByRole("radio", { name: "WhatsApp" }))
    escribir(/^Hora/, "00:30")
    escribir(/^¿Para qué\?/, "Mandarle los precios")
    await pulsar("Agendar")
    expect(s.de("POST", "/actividades")[0].cuerpo).toMatchObject({
      tipo: "whatsapp", contacto_id: "c1", programada_para: "2026-03-12T00:30:00+09:00", comentario: "Mandarle los precios", feedback: null,
    })
    expect(toast.success).toHaveBeenCalledWith("Listo, quedó agendado para el jueves 12 de marzo, 00:30.")
    await waitFor(() => expect(pedidos).toHaveLength(2))
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("un día que ya pasó se mira, no se agenda", async () => {
    montar(() => [], { ruta: "/?vista=mes" })
    fireEvent.click(await screen.findByRole("button", { name: "Ver el lunes 9 de marzo" }))
    expect(direccion()).toBe("/?vista=dia&fecha=2026-03-09")
    await waitFor(() => expect(pedidos).toHaveLength(2))
    expect(screen.queryByRole("button", { name: /^Agendar/ })).toBeNull()
  })

  it("si ese día ya tiene algo, lo dice y deja verlo", async () => {
    montar(() => [actividad("a", "2026-03-12T01:00:00Z")], { ruta: "/?vista=mes" })
    fireEvent.click(await screen.findByRole("button", { name: "Agendar el jueves 12 de marzo, ya tiene 1" }))
    await pulsar("Ver ese día")
    await waitFor(() => expect(direccion()).toBe("/?vista=dia&fecha=2026-03-12"))
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("«Nueva actividad» abre en el día que se mira; si ya pasó, hoy", async () => {
    montar(() => [], { ruta: "/?vista=dia&fecha=2026-03-20" })
    await pulsar("Nueva actividad")
    expect(valor("Día")).toBe("2026-03-20")
    await pulsar("Cancelar")
    for (let i = 0; i < 11; i++) {
      await pulsar("Día anterior")
    }
    await pulsar("Nueva actividad")
    expect(valor("Día")).toBe("2026-03-10")
  })

  it("dice qué falta y lleva ahí", async () => {
    const s = montar(() => [], { ruta: "/?vista=dia" })
    await pulsar("Nueva actividad")
    await pulsar("Agendar")
    expect(screen.getByRole("alert").textContent).toBe("Elige con quién.")
    await elegirContacto("Inés Paz")
    // Son las 23:00: hoy ya no queda una hora en punto que proponer.
    await pulsar("Agendar")
    expect(screen.getByRole("alert").textContent).toBe("Elige qué día y a qué hora.")
    escribir(/^Hora/, "22:00")
    await pulsar("Agendar")
    expect(screen.getByRole("alert").textContent).toBe("Ese momento ya pasó. Elige otro.")
    expect(s.de("POST", "/actividades")).toHaveLength(0)
  })

  it("avisa de Google Calendar solo con una visita o videollamada", async () => {
    const s = montar(() => [], { ruta: "/?vista=dia" })
    await pulsar("Nueva actividad")
    expect(screen.queryByText(/Google Calendar/)).toBeNull()
    await act(async () => void fireEvent.click(screen.getByRole("radio", { name: "Visita" })))
    expect(await screen.findByText(/Google Calendar/)).toBeTruthy()
    await act(async () => void fireEvent.click(screen.getByRole("radio", { name: "Tarea" })))
    expect(screen.queryByText(/Google Calendar/)).toBeNull()
    expect(s.de("GET", "/google/estado-calendar")).toHaveLength(1)
  })

  it("si nadie coincide, lo escrito pasa a ser el nombre de alguien nuevo", async () => {
    montar(() => [], { ruta: "/?vista=dia", rutas: { "GET /contactos": () => ({ json: [] }) } })
    await pulsar("Nueva actividad")
    act(() => screen.getByRole("combobox", { name: "Contacto" }).focus())
    escribir("Contacto", "Gabriela Nueva")
    fireEvent.click(await within(screen.getByRole("listbox")).findByRole("button", { name: "Es alguien nuevo: «Gabriela Nueva»" }))
    expect(valor("Nombre")).toBe("Gabriela Nueva")
  })

  it("alguien nuevo se crea ahí mismo, una sola vez aunque falle lo siguiente", async () => {
    let caida = true
    const s = montar(() => [], {
      ruta: "/?vista=dia",
      rutas: {
        "POST /contactos": (c) => ({ json: { ...c, id: "c9" } }),
        "POST /actividades": (c) => (caida ? sinRed() : { json: { ...c } }),
      },
    })
    await pulsar("Nueva actividad")
    await pulsar("Es alguien nuevo")
    escribir("Nombre", "Rosa Nueva")
    escribir(/^Hora/, "23:30")
    await pulsar("Agendar")
    expect(screen.getByRole("alert").textContent).toMatch(/No hay conexión/)
    caida = false
    await pulsar("Agendar")
    expect(s.de("POST", "/contactos")).toHaveLength(1)
    const envios = s.de("POST", "/actividades").map((l) => l.cuerpo!)
    expect(envios.map((c) => c.contacto_id)).toEqual(["c9", "c9"])
    expect(envios[0].id).toBe(envios[1].id)
  })

  it("salir con algo escrito pregunta antes", async () => {
    montar(() => [], { ruta: "/?vista=dia" })
    await pulsar("Nueva actividad")
    escribir(/^¿Para qué\?/, "Algo")
    await pulsar("Cancelar")
    expect(screen.getByText("¿Salir sin guardar?")).toBeTruthy()
  })
})

describe("hacer desde el día", () => {
  it("«Ya lo hice» registra esa actividad y vuelve a leer", async () => {
    const s = montar(() => [actividad("a", "2026-03-10T01:00:00Z")], {
      ruta: "/?vista=dia",
      rutas: {
        "POST /mi-dia/registrar": () => ({
          json: { actividad: { id: "a", tipo: "llamada", reportada_en: AHORA }, siguiente: null, etapa_movida: null, faltan: [], avance: null },
        }),
      },
    })
    await screen.findByText("Llama a Persona a")
    await pulsar("Ya lo hice: Llama a Persona a")
    await pulsar("Le interesa")
    expect(s.de("POST", "/mi-dia/registrar")[0].cuerpo).toMatchObject({ actividad_id: "a", contacto_id: "c-a" })
    await pulsar("Listo")
    await waitFor(() => expect(pedidos).toHaveLength(2))
  })

  it("una tarea interna dice qué es y basta «Ya quedó»", async () => {
    const s = montar(() => [actividad("a", "2026-03-10T01:00:00Z", { tipo_actividad: "tarea_interna", contacto_id: null, contacto_nombre: null, comentario: "Pagar la licencia" })], {
      ruta: "/?vista=dia",
      rutas: {
        "POST /mi-dia/registrar": () => ({
          json: { actividad: { id: "a", tipo: "tarea_interna", reportada_en: AHORA }, siguiente: null, etapa_movida: null, faltan: [], avance: null },
        }),
      },
    })
    expect(await screen.findAllByText("Pagar la licencia")).toHaveLength(1)
    await pulsar("Ya lo hice: Pagar la licencia")
    await pulsar("Ya quedó")
    expect(s.de("POST", "/mi-dia/registrar")[0].cuerpo).toEqual({ id: expect.any(String), actividad_id: "a" })
  })

  it("«Cambiar fecha» la mueve", async () => {
    const s = montar(() => [actividad("a", "2026-03-10T14:30:00Z")], {
      ruta: "/?vista=dia", rutas: { "PATCH /actividades/a": (c) => ({ json: c }) },
    })
    await screen.findByText("Llama a Persona a")
    await pulsar("Cambiar fecha: Llama a Persona a")
    expect([valor("Día"), valor(/^Hora/)]).toEqual(["2026-03-10", "23:30"])
    escribir("Día", "2026-03-11")
    await pulsar("Guardar")
    expect(s.de("PATCH", "/actividades/a")[0].cuerpo).toEqual({ programada_para: "2026-03-11T23:30:00+09:00" })
  })
})

describe("cuando no se sabe si se guardó", () => {
  const PERSONAS = { "GET /contactos": rutaContactos([{ id: "c1", nombre_completo: "Inés Paz" }, { id: "c2", nombre_completo: "Otro Señor" }] as never) }
  const agendar = async () => {
    await pulsar("Nueva actividad")
    await elegirContacto("Inés Paz")
    escribir(/^Hora/, "23:30")
    await pulsar("Agendar")
  }

  it("el contacto ya no se cambia: el envío anterior pudo quedar con esa persona", async () => {
    montar(() => [], { ruta: "/?vista=dia", rutas: { ...PERSONAS, "POST /actividades": sinRed } })
    await agendar()
    expect((screen.getByRole("button", { name: /^Contacto: Inés Paz/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/Para agendar con otra persona/)).toBeTruthy()
  })

  it("si el servidor la rechazó, sí se puede cambiar", async () => {
    montar(() => [], { ruta: "/?vista=dia", rutas: { ...PERSONAS, "POST /actividades": () => ({ status: 422, json: { detail: "No se puede." } }) } })
    await agendar()
    expect((screen.getByRole("button", { name: /^Contacto: Inés Paz/ }) as HTMLButtonElement).disabled).toBe(false)
  })

  it("al salir vuelve a leer; sin haber enviado nada, no", async () => {
    montar(() => [], { ruta: "/?vista=dia", rutas: { ...PERSONAS, "POST /actividades": sinRed } })
    await pulsar("Nueva actividad")
    await pulsar("Cancelar")
    expect(pedidos).toHaveLength(1)
    await agendar()
    await pulsar("Cancelar")
    await pulsar("Salir")
    await waitFor(() => expect(pedidos).toHaveLength(2))
  })

  it("lo mismo al cambiar la fecha", async () => {
    montar(() => [actividad("a", "2026-03-10T14:30:00Z")], { ruta: "/?vista=dia", rutas: { "PATCH /actividades/a": sinRed } })
    await screen.findByText("Llama a Persona a")
    await pulsar("Cambiar fecha: Llama a Persona a")
    await pulsar("Guardar")
    await pulsar("Cancelar")
    await waitFor(() => expect(pedidos).toHaveLength(2))
  })

  it("alguien nuevo va con el mismo `id`: repetir no crea otra persona", async () => {
    let caida = true
    const s = montar(() => [], {
      ruta: "/?vista=dia",
      rutas: { "POST /contactos": (c) => (caida ? sinRed() : { json: c }), "POST /actividades": (c) => ({ json: c }) },
    })
    await pulsar("Nueva actividad")
    await pulsar("Es alguien nuevo")
    escribir("Nombre", "Rosa Nueva")
    escribir(/^Hora/, "23:30")
    await pulsar("Agendar")
    caida = false
    await pulsar("Agendar")
    const ids = s.de("POST", "/contactos").map((l) => l.cuerpo!.id)
    expect(ids).toEqual([expect.stringMatching(/^[0-9a-f-]{36}$/), ids[0]])
  })
})

describe("si falla volver a leer", () => {
  const FALLO = "Ya quedó, pero la pantalla no se actualizó. Recarga la página."
  const registra = { "POST /mi-dia/registrar": () => ({ json: {
    actividad: { id: "a", tipo: "llamada", reportada_en: AHORA, resultado: "le_interesa" }, siguiente: null, etapa_movida: null, faltan: [], avance: null,
  } }) }
  const abrir = async (rutas: Parameters<typeof servidor>[0] = registra) => {
    let leidas = 0
    montar(() => (leidas++ ? sinRed() : [actividad("a", "2026-03-10T14:30:00Z")]), { ruta: "/?vista=dia", rutas })
    await screen.findByText("Llama a Persona a")
  }

  it("cancelar sin guardar no dice que quedó", async () => {
    await abrir()
    await pulsar("Ya lo hice: Llama a Persona a")
    await pulsar("Cancelar")
    await waitFor(() => expect(pedidos).toHaveLength(2))
    expect(toast.error).not.toHaveBeenCalled()
    expect(screen.getByText("Llama a Persona a")).toBeTruthy()
  })

  it("lo registrado lo dice, y la tarjeta queda como hecha", async () => {
    await abrir()
    await pulsar("Ya lo hice: Llama a Persona a")
    await pulsar("Le interesa")
    await pulsar("Listo")
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(FALLO))
    expect(screen.getByText("Llamada: Persona a")).toBeTruthy()
    expect(screen.queryByRole("button", { name: /^Ya lo hice/ })).toBeNull()
  })

  it("la que cambió de día sale de este", async () => {
    await abrir({ "PATCH /actividades/a": (c) => ({ json: c }) })
    await pulsar("Cambiar fecha: Llama a Persona a")
    escribir("Día", "2026-03-11")
    await pulsar("Guardar")
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(FALLO))
    expect(screen.queryByText("Llama a Persona a")).toBeNull()
  })
})

describe("cómo se dice la demora", () => {
  it("cuenta por día: la de otro día está atrasada; la de hoy, solo ya pasó la hora", async () => {
    montar(() => [actividad("a", "2026-03-08T01:00:00Z"), actividad("b", "2026-03-10T01:00:00Z")], { ruta: "/?vista=agenda" })
    expect(await screen.findByText("10:00 · Atrasada 2 días")).toBeTruthy()
    expect(screen.getByText("10:00 · Ya pasó la hora")).toBeTruthy()
  })

  it("en Semana y Mes lleva una marca, no solo el color", async () => {
    montar(() => [actividad("a", "2026-03-09T01:00:00Z"), actividad("b", "2026-03-10T14:30:00Z")], { ruta: "/?vista=semana" })
    const atrasada = await screen.findByRole("link", { name: /Persona a/ })
    expect(within(atrasada).getByRole("img", { name: /^Atrasada/ })).toBeTruthy()
    expect(within(screen.getByRole("link", { name: /Persona b/ })).queryByRole("img", { name: /^Atrasada/ })).toBeNull()
    await pulsar("Mes")
    expect(within(await screen.findByRole("link", { name: /Persona a/ })).getByRole("img", { name: /^Atrasada/ })).toBeTruthy()
  })

  it("el día de hoy marca dónde va la hora", async () => {
    montar(() => [actividad("a", "2026-03-10T01:00:00Z"), actividad("b", "2026-03-10T14:30:00Z")], { ruta: "/?vista=dia" })
    await screen.findByText("Llama a Persona a")
    const texto = document.querySelector("main, body")!.textContent!
    expect(texto.indexOf("Persona a")).toBeLessThan(texto.indexOf("Ahora, 23:00"))
    expect(texto.indexOf("Ahora, 23:00")).toBeLessThan(texto.indexOf("Persona b"))
  })
})

describe("Google Calendar y la reunión", () => {
  it("si Google no aceptó, se dice", async () => {
    const falla = (c: object | null) => ({ json: { ...c, google_calendar_event_id: "g", google_calendar_sync_error: "x" } })
    montar(() => [actividad("a", "2026-03-10T14:30:00Z", { tipo_actividad: "visita" })], {
      ruta: "/?vista=dia", rutas: { "PATCH /actividades/a": falla, "POST /actividades": falla },
    })
    await screen.findByText("Visita a Persona a")
    await pulsar("Cambiar fecha: Visita a Persona a")
    escribir("Día", "2026-03-11")
    await pulsar("Guardar")
    expect(toast.success).toHaveBeenCalledWith(
      "Listo, quedó para mañana, 23:30. No se pudo cambiar en Google Calendar. Cámbiala también ahí.",
    )
    await pulsar("Nueva actividad")
    await elegirContacto("Inés Paz")
    escribir(/^Hora/, "23:30")
    await pulsar("Agendar")
    expect(toast.success).toHaveBeenLastCalledWith("Listo, quedó agendado para hoy, 23:30. No llegó a tu Google Calendar.")
  })

  it("una videollamada con enlace deja unirse", async () => {
    montar(() => [actividad("a", AHORA, { tipo_actividad: "videollamada", google_meet_url: "https://meet.ejemplo.test/x" })], { ruta: "/?vista=dia" })
    expect((await screen.findByRole("link", { name: "Unirse: Reúnete con Persona a" })).getAttribute("href")).toBe("https://meet.ejemplo.test/x")
  })
})

it("al volver a la página se lee de nuevo", async () => {
  montar(() => [actividad("a", AHORA)], { ruta: "/?vista=dia" })
  await screen.findByText("Llama a Persona a")
  await act(async () => void fireEvent(document, new Event("visibilitychange")))
  await waitFor(() => expect(pedidos).toHaveLength(2))
})

describe("quien dirige", () => {
  const DE_MARIA = { responsable_id: "p2", responsable_nombre: "María Paz" }
  beforeEach(() => useAuthStore.setState({ perfil: SUPERVISOR }))

  it("ve de quién es cada una, si no es suya", async () => {
    montar(() => [actividad("a", AHORA, DE_MARIA), actividad("b", AHORA, { responsable_id: "p1", responsable_nombre: "Persona de prueba" })], { ruta: "/?vista=dia" })
    expect(await screen.findByText(/· María Paz/)).toBeTruthy()
    expect(screen.queryByText(/Persona de prueba/)).toBeNull()
    expect(screen.queryByText(/Tus llamadas/)).toBeNull()
    await pulsar("Cambiar fecha: Llama a Persona a")
    expect(within(screen.getByRole("dialog")).getByText(/María Paz/)).toBeTruthy()
    await pulsar("Cancelar")
    await pulsar("Semana")
    expect(await screen.findByRole("link", { name: /Persona a.*María/ })).toBeTruthy()
  })

  it("registrar la de otra persona ofrece solo sus ventas", async () => {
    const venta = (id: string, ejecutivo_id: string) => ({ ...OPORTUNIDAD, id, nombre: `Venta ${id}`, contacto_id: "c-a", ejecutivo_id })
    const s = montar(() => [actividad("a", AHORA, DE_MARIA)], {
      ruta: "/?vista=dia", rutas: { "GET /oportunidades": () => ({ json: [venta("o1", "p2"), venta("o2", "p1")] }) },
    })
    await screen.findByText("Llama a Persona a")
    await pulsar("Ya lo hice: Llama a Persona a")
    await pulsar("Le interesa")
    expect(s.de("POST", "/mi-dia/registrar")[0].cuerpo!.oportunidad_id).toBe("o1")
  })
})
