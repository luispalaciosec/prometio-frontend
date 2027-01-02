import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ECUADOR, setRegional } from "@/lib/regional-store"
import { listPerfiles } from "@/lib/perfil-api"
import { ActividadesPage } from "@/pages/ActividadesPage"
import { useAuthStore } from "@/store/auth-store"
import { elegirOpcion, enEspera, escribir, OPORTUNIDAD, pulsar, servidor, SUPERVISOR, VENDEDOR } from "@/test/mover"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
const MARIA = { ...VENDEDOR, id: "p2", nombre_completo: "María Paz" }
vi.mock("@/lib/perfil-api", () => ({ listPerfiles: vi.fn(async () => [VENDEDOR, MARIA]) }))

// jsdom no lo trae y los botones de opción lo usan.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never

const AHORA = "2026-03-10T14:00:00Z"
const act_ = (id: string, programada_para: string | null, extra: object = {}) => ({
  id, tipo: "llamada", contacto_id: `c-${id}`, contacto_nombre: `Persona ${id}`, oportunidad_id: null,
  responsable_id: "p1", programada_para, reportada_en: null, feedback: null, created_at: "2026-01-01T00:00:00Z", ...extra,
})
const sinRed = () => {
  throw new TypeError("Failed to fetch")
}
type Rutas = Parameters<typeof servidor>[0]

let consultas: URLSearchParams[]
function Testigo() {
  const { pathname, search } = useLocation()
  const navegar = useNavigate()
  return (
    <button data-testid="direccion" onClick={() => navegar(-1)}>
      {pathname + search}
    </button>
  )
}
const direccion = () => screen.getByTestId("direccion").textContent

/** `actividades` se lee en cada petición: una prueba puede cambiarla entre medio. */
function montar(actividades: () => object[], { ruta = "/agenda/actividades", rutas = {} as Rutas } = {}) {
  const s = servidor({
    "GET /actividades": (_, q) => {
      consultas.push(q)
      return { json: actividades() }
    },
    "GET /google-calendar/estado": () => ({ json: { conectado: true } }),
    ...rutas,
  })
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <ActividadesPage />
      <Testigo />
    </MemoryRouter>,
  )
  return s
}

const grupo = (nombre: string) => screen.findByRole("region", { name: new RegExp(`^${nombre}`) })
const personas = (region: HTMLElement) => within(region).getAllByRole("link").map((a) => a.textContent)
const fila = (id: string) => within(screen.getByText(`Persona ${id}`).closest("li")!)
const yaLoHice = (id: string) =>
  act(async () => void fireEvent.click(fila(id).getByRole("button", { name: /^Ya lo hice/ })))
const sinBuscar = () => waitFor(() => expect(screen.queryByText("Buscando sus ventas…")).toBeNull())
const elegirPestana = (nombre: string) =>
  act(async () => void fireEvent.mouseDown(screen.getByRole("tab", { name: nombre }), { button: 0 }))

beforeEach(() => {
  vi.clearAllMocks()
  consultas = []
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(AHORA) })
  useAuthStore.setState({ perfil: VENDEDOR })
})
afterEach(() => {
  vi.useRealTimers()
  setRegional(ECUADOR)
  vi.unstubAllGlobals()
})

describe("«Pendientes»", () => {
  it("es lo primero que se ve, y pide solo lo pendiente propio", async () => {
    montar(() => [act_("a", "2026-03-09T15:00:00Z")])
    expect(await screen.findByText("Persona a")).toBeTruthy()
    expect(screen.getByRole("tab", { name: "Pendientes" }).getAttribute("aria-selected")).toBe("true")
    expect(consultas.map(String)).toEqual(["pendientes=true&responsable_id=p1"])
    expect(screen.queryByRole("table")).toBeNull()
    expect(document.body.textContent).not.toMatch(/report/i)
  })

  // Ninguna de las dos zonas es la de este equipo ni la de la integración continua.
  it.each([
    // 23:00 en Tokio: a las 15:30Z ya es mañana allá, y hoy en casi todo el mundo.
    ["Asia/Tokyo", AHORA, "2026-03-10T14:30:00Z", "2026-03-10T15:30:00Z"],
    // 13:30 en Honolulu: a las 05:00Z del 11 allá todavía es el 10.
    ["Pacific/Honolulu", "2026-03-10T23:30:00Z", "2026-03-11T05:00:00Z", "2026-03-11T10:30:00Z"],
  ])("el día es el de la empresa (%s)", async (zona_horaria, ahora, hoy, manana) => {
    vi.setSystemTime(new Date(ahora))
    setRegional({ ...ECUADOR, zona_horaria })
    montar(() => [act_("manana", manana), act_("hoy", hoy)])
    expect(personas(await grupo("Hoy"))).toEqual(["Persona hoy"])
    expect(personas(await grupo("Próximas"))).toEqual(["Persona manana"])
  })

  it("atrasadas, la más reciente primero; las demás por hora; sin fecha, al final de Próximas", async () => {
    setRegional({ ...ECUADOR, zona_horaria: "Asia/Tokyo" })
    montar(() => [
      act_("sinfecha", null), act_("lejos", "2026-03-20T12:00:00Z"), act_("vieja", "2026-01-02T12:00:00Z"),
      act_("cerca", "2026-03-12T12:00:00Z"), act_("hoy2", "2026-03-10T14:50:00Z"),
      // Hoy, pero ya pasó la hora: está atrasada, como en Inicio. Con desfase: no se ordena como texto.
      act_("hace1h", "2026-03-10T22:00:00+09:00"), act_("ayer", "2026-03-09T23:00:00Z"), act_("hoy1", "2026-03-10T14:20:00Z"),
      act_("hecha", "2026-03-09T12:00:00Z", { reportada_en: "2026-03-09T13:00:00Z" }),
    ])
    const atrasadas = await grupo("Atrasadas")
    expect(personas(atrasadas)).toEqual(["Persona hace1h", "Persona ayer", "Persona vieja"])
    expect(within(atrasadas).getByRole("heading").textContent).toBe("Atrasadas3")
    expect(personas(await grupo("Hoy"))).toEqual(["Persona hoy1", "Persona hoy2"])
    expect(personas(await grupo("Próximas"))).toEqual(["Persona cerca", "Persona lejos", "Persona sinfecha"])
    expect(fila("sinfecha").getByText(/Sin fecha/)).toBeTruthy()
    expect(screen.queryByText("Persona hecha")).toBeNull()
  })

  it("lleva a la venta; sin venta, al contacto", async () => {
    montar(() => [act_("a", AHORA, { oportunidad_id: "o1" }), act_("b", AHORA)])
    const enlace = async (n: string) => (await screen.findByRole("link", { name: n })).getAttribute("href")
    expect(await enlace("Persona a")).toBe("/pipeline/o1")
    expect(await enlace("Persona b")).toBe("/contactos/c-b")
  })

  it("vacío: dice qué hacer, con botón a Contactos", async () => {
    montar(() => [])
    expect(await screen.findByText("No tienes nada pendiente.")).toBeTruthy()
    expect(screen.getByText("Agenda el siguiente paso desde un contacto o una venta.")).toBeTruthy()
    expect(screen.getByRole("link", { name: "Ir a Contactos" }).getAttribute("href")).toBe("/contactos")
  })

  it("si no se pudo leer, no parece que no hay nada, y se puede repetir", async () => {
    let caida = true
    montar(() => (caida ? sinRed() : [act_("a", AHORA)]))
    await screen.findByText("No se pudieron cargar los pendientes")
    expect(screen.queryByText("No tienes nada pendiente.")).toBeNull()
    caida = false
    await pulsar("Intentar de nuevo")
    expect(await screen.findByText("Persona a")).toBeTruthy()
  })
})

describe("al volver a la página", () => {
  const volver = () => act(async () => void fireEvent(document, new Event("visibilitychange")))

  it("lo que ya pasó de hora sube a Atrasadas y la lista se lee de nuevo, sin cerrar lo abierto", async () => {
    let filas = [act_("a", "2026-03-10T14:05:00Z"), act_("b", "2026-03-10T14:06:00Z")]
    montar(() => filas)
    await grupo("Hoy")
    await yaLoHice("a")
    await sinBuscar()
    escribir("Qué pasó", "A medias")
    const texto = screen.getByLabelText("Qué pasó") as HTMLTextAreaElement
    vi.setSystemTime(new Date("2026-03-10T15:00:00Z"))
    filas = [...filas, act_("c", "2026-03-10T14:07:00Z")]
    await volver()
    expect(personas(await grupo("Atrasadas"))).toEqual(["Persona c", "Persona b"])
    expect(consultas).toHaveLength(2)
    expect(texto.isConnected).toBe(true)
    expect(texto.value).toBe("A medias")
  })

  it("si no se puede leer, quedan las que había, en su grupo de ahora", async () => {
    let caida = false
    montar(() => (caida ? sinRed() : [act_("a", "2026-03-10T14:05:00Z")]))
    await grupo("Hoy")
    caida = true
    vi.setSystemTime(new Date("2026-03-10T15:00:00Z"))
    await volver()
    expect(personas(await grupo("Atrasadas"))).toEqual(["Persona a"])
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("no hace nada mientras está oculta", async () => {
    montar(() => [act_("a", AHORA)])
    await screen.findByText("Persona a")
    const oculta = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden")
    await volver()
    oculta.mockRestore()
    expect(consultas).toHaveLength(1)
  })
})

describe("«Ya lo hice»", () => {
  const DOS = [act_("a", "2026-03-09T15:00:00Z"), act_("b", "2026-03-08T15:00:00Z")]

  it("registra ahí mismo: la fila sale, el número baja y el foco queda en el grupo sin mover la página", async () => {
    let filas = DOS
    const s = montar(() => filas, {
      rutas: { "PATCH /actividades/a": (c) => { filas = [DOS[1]]; return { json: { ...DOS[0], ...c } } } },
    })
    const foco = vi.spyOn(HTMLElement.prototype, "focus")
    await screen.findByText("Persona a")
    await yaLoHice("a")
    await sinBuscar()
    escribir("Qué pasó", "Aceptó.")
    const guardar = screen.getByRole("button", { name: "Guardar" })
    guardar.focus()
    foco.mockClear()
    await act(async () => void fireEvent.click(guardar))
    expect(s.de("PATCH", "/actividades/a")[0].cuerpo).toMatchObject({ feedback: "Aceptó." })
    expect(toast.success).toHaveBeenCalledWith("Listo, quedó registrado.")
    expect(screen.queryByText("Persona a")).toBeNull()
    const titulo = within(await grupo("Atrasadas")).getByRole("heading")
    expect(titulo.textContent).toBe("Atrasadas1")
    await waitFor(() => expect(document.activeElement).toBe(titulo))
    expect(foco.mock.calls).toEqual([[{ preventScroll: true }]])
    foco.mockRestore()
    await waitFor(() => expect(consultas).toHaveLength(2))
  })

  it("con la última, el foco va al título de la página", async () => {
    let filas = [DOS[0]]
    montar(() => filas, { rutas: { "PATCH /actividades/a": () => { filas = []; return { json: DOS[0] } } } })
    await screen.findByText("Persona a")
    await yaLoHice("a")
    await sinBuscar()
    screen.getByRole("button", { name: "Guardar" }).focus()
    await pulsar("Guardar")
    await screen.findByText("No tienes nada pendiente.")
    expect(document.activeElement?.tagName).toBe("H1")
  })

  it("si la lista no se puede actualizar después, la fila sale igual y se dice", async () => {
    let caida = false
    montar(() => (caida ? sinRed() : DOS), {
      rutas: { "PATCH /actividades/a": () => { caida = true; return { json: DOS[0] } } },
    })
    await screen.findByText("Persona a")
    await yaLoHice("a")
    await sinBuscar()
    await pulsar("Guardar")
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Ya quedó, pero la pantalla no se actualizó. Recarga la página."),
    )
    expect(screen.queryByText("Persona a")).toBeNull()
    expect(screen.getByText("Persona b")).toBeTruthy()
  })

  it("pregunta para qué venta, solo entre las de ese contacto", async () => {
    const venta = (id: string, contacto_id: string) => ({ ...OPORTUNIDAD, id, nombre: `Venta ${id}`, contacto_id })
    const s = montar(() => DOS, {
      rutas: {
        "GET /oportunidades": () => ({ json: [venta("o1", "c-a"), venta("o2", "c-a"), venta("o3", "c-b")] }),
        "PATCH /actividades/a": () => ({ json: DOS[0] }),
      },
    })
    await screen.findByText("Persona a")
    await yaLoHice("a")
    fireEvent.click(await screen.findByRole("radio", { name: "Venta o2" }))
    expect(screen.queryByRole("radio", { name: "Venta o3" })).toBeNull()
    await pulsar("Guardar")
    expect(s.de("PATCH", "/actividades/a")[0].cuerpo!.oportunidad_id).toBe("o2")
  })

  it("dos toques son un envío; si falla, sigue el texto y el error", async () => {
    const espera = enEspera()
    const s = montar(() => DOS, { rutas: { "PATCH /actividades/a": () => espera.respuesta } })
    await screen.findByText("Persona a")
    await yaLoHice("a")
    await sinBuscar()
    escribir("Qué pasó", "Aceptó.")
    const formulario = screen.getByLabelText("Qué pasó").closest("form")!
    await act(async () => {
      fireEvent.submit(formulario)
      fireEvent.submit(formulario)
    })
    await espera.llega({ status: 500, json: {} })
    expect(s.de("PATCH", "/actividades/a")).toHaveLength(1)
    expect((screen.getByLabelText("Qué pasó") as HTMLTextAreaElement).value).toBe("Aceptó.")
    expect(within(formulario).getByText(/Algo falló de nuestro lado/)).toBeTruthy()
  })

  it.each([
    ["abrir otra fila", () => yaLoHice("b")],
    ["filtrar por tipo", () => elegirOpcion("Tipo", "Visita")],
    ["cambiar de pestaña", () => elegirPestana("Todas")],
  ])("mientras se guarda, %s no pierde lo escrito", async (_, otraCosa) => {
    const espera = enEspera()
    montar(() => DOS, { rutas: { "PATCH /actividades/a": () => espera.respuesta } })
    await screen.findByText("Persona a")
    await yaLoHice("a")
    await sinBuscar()
    escribir("Qué pasó", "Aceptó.")
    const texto = screen.getByLabelText("Qué pasó") as HTMLTextAreaElement
    await pulsar("Guardar")
    await otraCosa()
    await espera.llega({ status: 500, json: {} })
    expect(texto.isConnected).toBe(true)
    expect(texto.value).toBe("Aceptó.")
  })

  it("actualizar la lista no cierra lo abierto, aunque su hora pase o ya no venga", async () => {
    useAuthStore.setState({ perfil: SUPERVISOR })
    let filas = [act_("a", "2026-03-10T14:05:00Z"), act_("b", "2026-03-10T14:06:00Z")]
    montar(() => filas)
    await grupo("Hoy")
    await yaLoHice("a")
    await sinBuscar()
    escribir("Qué pasó", "A medias")
    const texto = screen.getByLabelText("Qué pasó") as HTMLTextAreaElement
    vi.setSystemTime(new Date("2026-03-10T14:10:00Z"))
    await elegirOpcion("Responsable", "Todo el equipo")
    await grupo("Atrasadas")
    expect(texto.isConnected).toBe(true)
    filas = []
    await elegirOpcion("Responsable", "María Paz")
    await waitFor(() => expect(consultas).toHaveLength(3))
    await waitFor(() => expect(screen.queryByText("Persona b")).toBeNull())
    expect(texto.isConnected).toBe(true)
    expect(texto.value).toBe("A medias")
  })

  it("cancelar devuelve el foco al botón; tras un fallo sin respuesta, actualiza la lista", async () => {
    let filas = DOS
    montar(() => filas, { rutas: { "PATCH /actividades/a": () => { filas = [DOS[1]]; return sinRed() } } })
    await screen.findByText("Persona a")
    await yaLoHice("a")
    await pulsar("Cancelar")
    expect(document.activeElement).toBe(fila("a").getByRole("button", { name: /^Ya lo hice/ }))
    expect(consultas).toHaveLength(1)
    await yaLoHice("a")
    await sinBuscar()
    await pulsar("Guardar")
    await pulsar("Cancelar")
    await waitFor(() => expect(screen.queryByText("Persona a")).toBeNull())
    expect(consultas).toHaveLength(2)
  })
})

describe("quien dirige", () => {
  beforeEach(() => useAuthStore.setState({ perfil: SUPERVISOR }))

  it("abre con lo suyo y «Responsable» deja ver al equipo, diciendo de quién es", async () => {
    montar(() => [act_("a", AHORA, { responsable_id: "p2" })])
    await screen.findByText("Persona a")
    expect(consultas[0].get("responsable_id")).toBe("p1")
    await elegirOpcion("Responsable", "Todo el equipo")
    await waitFor(() => expect(consultas).toHaveLength(2))
    expect(consultas[1].get("responsable_id")).toBeNull()
    expect(consultas[1].get("pendientes")).toBe("true")
    await screen.findByText("Persona a")
    expect(fila("a").getByText(/María Paz/)).toBeTruthy()
  })

  it("completar la de otra persona ofrece solo las ventas de esa persona", async () => {
    const venta = (id: string, ejecutivo_id: string) =>
      ({ ...OPORTUNIDAD, id, nombre: `Venta ${id}`, contacto_id: "c-a", ejecutivo_id })
    montar(() => [act_("a", AHORA, { responsable_id: "p2" })], {
      rutas: { "GET /oportunidades": () => ({ json: [venta("o1", "p2"), venta("o2", "p3")] }) },
    })
    await screen.findByText("Persona a")
    await yaLoHice("a")
    expect(await screen.findByText("Se guarda para la venta Venta o1.")).toBeTruthy()
  })

  it("«responsable=equipo» abre con el equipo; lo que se elige después reemplaza a la dirección", async () => {
    montar(() => [], { ruta: "/agenda/actividades?responsable=equipo" })
    await waitFor(() => expect(consultas.map(String)).toEqual(["pendientes=true"]))
    expect(screen.getByRole("combobox", { name: "Responsable" }).textContent).toBe("Todo el equipo")
    await elegirOpcion("Responsable", "Lo mío")
    await waitFor(() => expect(consultas.at(-1)!.get("responsable_id")).toBe("p1"))
    expect(direccion()).toBe("/agenda/actividades?responsable=p1")
    await elegirOpcion("Responsable", "Todo el equipo")
    expect(direccion()).toBe("/agenda/actividades?responsable=equipo")
    await elegirPestana("Todas")
    expect(direccion()).toBe("/agenda/actividades?responsable=equipo&tab=todas")
  })

  it("si no cargan los nombres, la de otra persona lo dice", async () => {
    vi.mocked(listPerfiles).mockRejectedValueOnce(new Error("x"))
    montar(() => [act_("a", AHORA, { responsable_id: "p2" }), act_("b", AHORA)], {
      ruta: "/agenda/actividades?responsable=equipo",
    })
    await screen.findByText("Persona a")
    expect(fila("a").getByText(/De otra persona/)).toBeTruthy()
    expect(fila("b").queryByText(/De otra persona/)).toBeNull()
  })

  it("sin la lista de esa persona, el grupo de lo abierto no lleva número", async () => {
    const lenta = enEspera()
    montar(() => [], {
      rutas: {
        "GET /actividades": (_, q) =>
          q.get("responsable_id") === "p1" ? { json: [act_("a", "2026-03-09T15:00:00Z")] } : lenta.respuesta,
      },
    })
    const numero = async () => within(await grupo("Atrasadas")).getByRole("heading").textContent
    await screen.findByText("Persona a")
    await yaLoHice("a")
    expect(await numero()).toBe("Atrasadas1")
    await elegirOpcion("Responsable", "María Paz")
    expect(await numero()).toBe("Atrasadas")
    await lenta.llega({ status: 500, json: {} })
    await screen.findByText("No se pudieron cargar los pendientes")
    expect(await numero()).toBe("Atrasadas")
  })

  it("una respuesta vieja que llega tarde no reemplaza a la que se eligió", async () => {
    const lenta = enEspera()
    montar(() => [], {
      rutas: {
        "GET /actividades": (_, q) =>
          q.get("responsable_id") === "p1" ? lenta.respuesta : { json: [act_("b", AHORA, { responsable_id: "p2" })] },
      },
    })
    await waitFor(() => screen.getByRole("combobox", { name: "Responsable" }))
    await elegirOpcion("Responsable", "María Paz")
    await screen.findByText("Persona b")
    await lenta.llega({ json: [act_("a", AHORA)] })
    expect(screen.queryByText("Persona a")).toBeNull()
  })

  it("sin nada pendiente de otra persona no dice «No tienes»", async () => {
    montar(() => [])
    await screen.findByText("No tienes nada pendiente.")
    await elegirOpcion("Responsable", "María Paz")
    expect(await screen.findByText("Nada pendiente")).toBeTruthy()
    expect(screen.queryByText("No tienes nada pendiente.")).toBeNull()
  })

  it("el enlace de una sugerencia puede ser de alguien del equipo: abre con todos", async () => {
    montar(() => [], { ruta: "/agenda/actividades?actividad=x" })
    await waitFor(() => expect(consultas).toHaveLength(1))
    expect(consultas[0].get("responsable_id")).toBeNull()
  })
})

it("un vendedor con «responsable=equipo» ve lo suyo", async () => {
  montar(() => [act_("a", AHORA)], { ruta: "/agenda/actividades?responsable=equipo" })
  await screen.findByText("Persona a")
  expect(consultas.map(String)).toEqual(["pendientes=true&responsable_id=p1"])
  expect(screen.queryByRole("combobox", { name: "Responsable" })).toBeNull()
})

describe("«Todas»", () => {
  it("la pestaña va en la dirección, y «atrás» vuelve", async () => {
    montar(() => [act_("a", AHORA)])
    await screen.findByText("Persona a")
    await elegirPestana("Todas")
    expect(direccion()).toBe("/agenda/actividades?tab=todas")
    expect(await screen.findByRole("table")).toBeTruthy()
    await act(async () => void fireEvent.click(screen.getByTestId("direccion")))
    expect(direccion()).toBe("/agenda/actividades")
    expect(screen.queryByRole("table")).toBeNull()
  })

  it("el enlace abre la tabla del mes, con lo hecho", async () => {
    montar(() => [act_("a", AHORA, { reportada_en: AHORA })], { ruta: "/agenda/actividades?tab=todas" })
    const tabla = within(await screen.findByRole("table"))
    expect(tabla.getByText("Persona a")).toBeTruthy()
    expect(tabla.getByRole("columnheader", { name: "Hecha" })).toBeTruthy()
    expect(consultas.map(String)).toEqual(["mes=2026-03&responsable_id=p1"])
    expect(document.body.textContent).not.toMatch(/report/i)
  })

  it("quien dirige ve al equipo, como antes; lo que elige vale para las dos", async () => {
    useAuthStore.setState({ perfil: SUPERVISOR })
    montar(() => [act_("a", AHORA)], { ruta: "/agenda/actividades?tab=todas" })
    await screen.findByRole("table")
    const delMes = () => consultas.filter((q) => q.has("mes"))
    expect(delMes()[0].get("responsable_id")).toBeNull()
    await elegirOpcion("Responsable", "María Paz")
    await waitFor(() => expect(delMes()).toHaveLength(2))
    expect(delMes()[1].get("responsable_id")).toBe("p2")
    await elegirPestana("Pendientes")
    expect(consultas.at(-1)!.get("pendientes")).toBe("true")
    expect(consultas.at(-1)!.get("responsable_id")).toBe("p2")
  })

  it("el tipo aplica a las dos", async () => {
    montar(() => [act_("a", AHORA), act_("b", AHORA, { tipo: "visita" })])
    await screen.findByText("Persona a")
    await elegirOpcion("Tipo", "Visita")
    expect(screen.queryByText("Persona a")).toBeNull()
    expect(screen.getByText("Persona b")).toBeTruthy()
    await elegirPestana("Todas")
    const tabla = within(await screen.findByRole("table"))
    expect(tabla.queryByText("Persona a")).toBeNull()
    expect(tabla.getByText("Persona b")).toBeTruthy()
  })

  it("si no se pudo leer, no dice que no hay actividades", async () => {
    montar(sinRed, { ruta: "/agenda/actividades?tab=todas" })
    expect(await screen.findByText("No se pudieron cargar las actividades")).toBeTruthy()
    expect(screen.queryByText(/No hay actividades/)).toBeNull()
  })
})

describe("el formulario de «Ya lo hice»", () => {
  it("al abrirlo se ve y el foco va a su primer campo", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }))
    const mostrar = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {})
    montar(() => [act_("a", "2026-03-09T15:00:00Z")])
    await screen.findByText("Persona a")
    await yaLoHice("a")
    expect(document.activeElement).toBe(screen.getByLabelText("Cuándo fue"))
    expect(mostrar).toHaveBeenCalledExactlyOnceWith({ behavior: "auto", block: "nearest" })
    expect((mostrar.mock.contexts[0] as Element).contains(document.activeElement)).toBe(true)
    mostrar.mockRestore()
  })

  it("con algo escrito, «Cancelar» pregunta; al salir, el foco vuelve a su botón", async () => {
    montar(() => [act_("a", "2026-03-09T15:00:00Z")])
    await screen.findByText("Persona a")
    await yaLoHice("a")
    escribir("Qué pasó", "Pidió precios.")
    await pulsar("Cancelar")
    await pulsar("Salir")
    await waitFor(() => expect(screen.queryByLabelText("Qué pasó")).toBeNull())
    expect(document.activeElement).toBe(fila("a").getByRole("button", { name: /^Ya lo hice/ }))
  })
})
