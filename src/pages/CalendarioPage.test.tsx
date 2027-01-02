import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter, useLocation } from "react-router-dom"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ECUADOR, setRegional } from "@/lib/regional-store"
import { CalendarioPage } from "@/pages/CalendarioPage"
import { useAuthStore } from "@/store/auth-store"
import { elegirContacto, rutaContactos } from "@/test/contactos"
import { escribir, pulsar, servidor, VENDEDOR } from "@/test/mover"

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
    expect(direccion()).toBe("/agenda/calendario?vista=agenda")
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
      tipo: "whatsapp", contacto_id: "c1", programada_para: "2026-03-12T00:30:00+09:00", feedback: "Mandarle los precios",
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

  it("alguien nuevo se crea ahí mismo, una sola vez aunque falle lo siguiente", async () => {
    let caida = true
    const s = montar(() => [], {
      ruta: "/?vista=dia",
      rutas: {
        "POST /contactos": (c) => ({ json: { id: "c9", ...c } }),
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
