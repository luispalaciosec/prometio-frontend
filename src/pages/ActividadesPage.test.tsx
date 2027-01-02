import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { NotaSinGuardar } from "@/components/registro/NotaSinGuardar"
import { guardarBorrador } from "@/lib/borrador-nota"
import { ECUADOR, setRegional } from "@/lib/regional-store"
import { listPerfiles } from "@/lib/perfil-api"
import { ActividadesPage } from "@/pages/ActividadesPage"
import { useAuthStore } from "@/store/auth-store"
import { elegirContacto, rutaContactos } from "@/test/contactos"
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
const hecha = (id: string, extra: object = {}) => act_(id, AHORA, { reportada_en: AHORA, ...extra })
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
    "POST /mi-dia/registrar": (c) => ({ json: registro(String(c!.actividad_id)) }),
    "GET /google/estado-calendar": () => ({ json: { conectado: true } }),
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
const personas = (region: HTMLElement) => within(region).getAllByRole("link", { name: /Persona \w+$/ }).map((a) => a.textContent!.replace("Llama a ", ""))
const fila = (id: string) => within(screen.getByText(new RegExp(`Persona ${id}$`)).closest("li")!)
const yaLoHice = (id: string) =>
  act(async () => void fireEvent.click(fila(id).getByRole("button", { name: /^Ya lo hice/ })))
const registro = (id: string) => ({
  actividad: act_(id, null, { reportada_en: AHORA }), siguiente: null, etapa_movida: null, faltan: [], avance: null,
})
const nota = () => screen.getByLabelText(/^Nota/) as HTMLTextAreaElement
const elegirPestana = (nombre: string) =>
  act(async () => void fireEvent.mouseDown(screen.getByRole("tab", { name: nombre }), { button: 0 }))

beforeEach(() => {
  vi.clearAllMocks()
  window.sessionStorage.clear()
  consultas = []
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(AHORA) })
  useAuthStore.setState({ perfil: VENDEDOR })
})
afterEach(() => {
  vi.useRealTimers()
  setRegional(ECUADOR)
  vi.unstubAllGlobals()
})

describe("«Por hacer»", () => {
  it("es lo primero que se ve, y pide solo lo pendiente propio", async () => {
    montar(() => [act_("a", "2026-03-09T15:00:00Z")])
    expect(await screen.findByText(/Persona a$/)).toBeTruthy()
    expect(screen.getByRole("tab", { name: "Por hacer" }).getAttribute("aria-selected")).toBe("true")
    expect(consultas.map(String)).toEqual(["pendientes=true&responsable_id=p1"])
    expect(screen.queryByRole("table")).toBeNull()
    expect(document.body.textContent).not.toMatch(/report/i)
  })

  it("se vuelve a leer al guardar una nota desde el aviso", async () => {
    guardarBorrador("p1", "x", "Nota valiosa.", "Ana")
    let filas = [act_("a", "2026-03-09T15:00:00Z")]
    montar(() => filas, { rutas: { "GET /actividades/x": () => ({ json: act_("x", null) }) } })
    render(<NotaSinGuardar />)
    expect(await screen.findByText(/Persona a$/)).toBeTruthy()
    filas = [act_("b", "2026-03-09T15:00:00Z")]
    await pulsar("Guardar")
    expect(await screen.findByText(/Persona b$/)).toBeTruthy()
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
      // Hoy, pero ya pasó la hora: sigue en Hoy, como en Mi día. Con desfase: no se ordena como texto.
      act_("hace1h", "2026-03-10T22:00:00+09:00"), act_("ayer", "2026-03-09T13:00:00Z"), act_("hoy1", "2026-03-10T14:20:00Z"),
      act_("hecha", "2026-03-09T12:00:00Z", { reportada_en: "2026-03-09T13:00:00Z" }),
    ])
    const atrasadas = await grupo("Atrasadas")
    expect(personas(atrasadas)).toEqual(["Persona ayer", "Persona vieja"])
    expect(within(atrasadas).getByRole("heading").textContent).toBe("Atrasadas2")
    expect(personas(await grupo("Hoy"))).toEqual(["Persona hace1h", "Persona hoy1", "Persona hoy2"])
    expect(fila("hace1h").getByText("Hoy, 22:00 · Ya pasó la hora")).toBeTruthy()
    expect(fila("hoy1").queryByText(/Ya pasó/)).toBeNull()
    expect(personas(await grupo("Próximas"))).toEqual(["Persona cerca", "Persona lejos", "Persona sinfecha"])
    expect(fila("sinfecha").getByText(/Sin fecha/)).toBeTruthy()
    expect(screen.queryByText(/Persona hecha$/)).toBeNull()
  })

  it("lleva a la venta; sin venta, al contacto", async () => {
    montar(() => [act_("a", AHORA, { oportunidad_id: "o1" }), act_("b", AHORA)])
    const enlace = async (n: string) => (await screen.findByRole("link", { name: `Llama a ${n}` })).getAttribute("href")
    expect(await enlace("Persona a")).toBe("/pipeline/o1")
    expect(await enlace("Persona b")).toBe("/contactos/c-b")
  })

  it("vacío: dice para qué sirve y agenda ahí mismo", async () => {
    const s = montar(() => [], { rutas: { "GET /contactos": rutaContactos([{ id: "c1", nombre_completo: "Ana" }] as never) } })
    expect(await screen.findByText("No tienes nada por hacer.")).toBeTruthy()
    await pulsar("Agendar algo")
    await elegirContacto("Ana")
    await pulsar("Agendar")
    expect(s.de("POST", "/actividades")[0].cuerpo).toMatchObject({ tipo: "llamada", contacto_id: "c1" })
    await waitFor(() => expect(consultas).toHaveLength(2))
  })

  it("si no se pudo leer, no parece que no hay nada, y se puede repetir", async () => {
    let caida = true
    montar(() => (caida ? sinRed() : [act_("a", AHORA)]))
    await screen.findByText("No se pudo cargar lo que tienes por hacer")
    expect(screen.queryByText("No tienes nada por hacer.")).toBeNull()
    caida = false
    await pulsar("Intentar de nuevo")
    expect(await screen.findByText(/Persona a$/)).toBeTruthy()
  })
})

describe("al volver a la página", () => {
  const volver = () => act(async () => void fireEvent(document, new Event("visibilitychange")))

  it("lo que quedó de otro día sube a Atrasadas y la lista se lee de nuevo, sin cerrar lo abierto", async () => {
    let filas = [act_("a", "2026-03-10T14:05:00Z"), act_("b", "2026-03-10T14:06:00Z")]
    montar(() => filas)
    await grupo("Hoy")
    await yaLoHice("a")
    await pulsar("Le interesa")
    escribir(/^Nota/, "A medias")
    const texto = nota()
    vi.setSystemTime(new Date("2026-03-11T15:00:00Z"))
    filas = [filas[1], act_("c", "2026-03-10T14:07:00Z")]
    await volver()
    await waitFor(() => expect(consultas).toHaveLength(2))
    expect(texto.isConnected).toBe(true)
    expect(texto.value).toBe("A medias")
    await pulsar("Listo")
    expect(personas(await grupo("Atrasadas"))).toEqual(["Persona c", "Persona b"])
  })

  it("si no se puede leer, quedan las que había, en su grupo de ahora", async () => {
    let caida = false
    montar(() => (caida ? sinRed() : [act_("a", "2026-03-10T14:05:00Z")]))
    await grupo("Hoy")
    caida = true
    vi.setSystemTime(new Date("2026-03-11T15:00:00Z"))
    await volver()
    expect(personas(await grupo("Atrasadas"))).toEqual(["Persona a"])
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("no hace nada mientras está oculta", async () => {
    montar(() => [act_("a", AHORA)])
    await screen.findByText(/Persona a$/)
    const oculta = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden")
    await volver()
    oculta.mockRestore()
    expect(consultas).toHaveLength(1)
  })
})

describe("«Ya lo hice»", () => {
  const DOS = [act_("a", "2026-03-09T15:00:00Z"), act_("b", "2026-03-08T15:00:00Z")]
  const abrirA = async () => {
    await screen.findByText(/Persona a$/)
    await yaLoHice("a")
  }

  it("dos toques: la fila sale, el número baja y el foco queda en el grupo sin mover la página", async () => {
    let filas = DOS
    const s = montar(() => filas, {
      rutas: { "POST /mi-dia/registrar": () => { filas = [DOS[1]]; return { json: registro("a") } } },
    })
    await abrirA()
    await pulsar("Le interesa")
    expect(s.de("POST", "/mi-dia/registrar").map((l) => l.cuerpo)).toEqual([
      expect.objectContaining({ actividad_id: "a", contacto_id: "c-a", resultado: "le_interesa" }),
    ])
    expect(screen.queryByText(/Persona a$/)).toBeNull()
    const foco = vi.spyOn(HTMLElement.prototype, "focus")
    await pulsar("Listo")
    const titulo = within(await grupo("Atrasadas")).getByRole("heading")
    expect(titulo.textContent).toBe("Atrasadas1")
    await waitFor(() => expect(document.activeElement).toBe(titulo))
    const enTitulo = foco.mock.calls.filter((_, i) => foco.mock.contexts[i] === titulo)
    expect(enTitulo).toEqual([[{ preventScroll: true }]])
    foco.mockRestore()
    await waitFor(() => expect(consultas).toHaveLength(2))
  })

  it("con la última, el foco va al título de la página", async () => {
    let filas = [DOS[0]]
    montar(() => filas, {
      rutas: { "POST /mi-dia/registrar": () => { filas = []; return { json: registro("a") } } },
    })
    await abrirA()
    await pulsar("Le interesa")
    await pulsar("Listo")
    await screen.findByText("No tienes nada por hacer.")
    await waitFor(() => expect(document.activeElement?.tagName).toBe("H1"))
  })

  it("si la lista no se puede actualizar después, la fila sale igual y se dice", async () => {
    let caida = false
    montar(() => (caida ? sinRed() : DOS), {
      rutas: { "POST /mi-dia/registrar": () => { caida = true; return { json: registro("a") } } },
    })
    await abrirA()
    await pulsar("Le interesa")
    await pulsar("Listo")
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Ya quedó, pero la pantalla no se actualizó. Recarga la página."),
    )
    expect(screen.queryByText(/Persona a$/)).toBeNull()
    expect(screen.getByText(/Persona b$/)).toBeTruthy()
  })

  it("pregunta para qué venta, solo entre las de ese contacto", async () => {
    const venta = (id: string, contacto_id: string) => ({ ...OPORTUNIDAD, id, nombre: `Venta ${id}`, contacto_id })
    const s = montar(() => DOS, {
      rutas: { "GET /oportunidades": () => ({ json: [venta("o1", "c-a"), venta("o2", "c-a"), venta("o3", "c-b")] }) },
    })
    await abrirA()
    expect(screen.queryByRole("button", { name: "Venta o3" })).toBeNull()
    await pulsar("Venta o2")
    await pulsar("Le interesa")
    expect(s.de("POST", "/mi-dia/registrar")[0].cuerpo!.oportunidad_id).toBe("o2")
  })

  it("cancelar devuelve el foco al botón; tras un fallo sin respuesta, actualiza la lista", async () => {
    let filas = DOS
    montar(() => filas, { rutas: { "POST /mi-dia/registrar": () => { filas = [DOS[1]]; return sinRed() } } })
    await abrirA()
    await pulsar("Cancelar")
    await waitFor(() => expect(document.activeElement).toBe(fila("a").getByRole("button", { name: /^Ya lo hice/ })))
    await yaLoHice("a")
    await pulsar("Le interesa")
    expect(screen.getByRole("alert").textContent).toMatch(/No hay conexión/)
    await pulsar("Cancelar")
    await waitFor(() => expect(screen.queryByText(/Persona a$/)).toBeNull())
    await waitFor(() => expect(document.activeElement?.textContent).toBe("Atrasadas1"))
  })
})

describe("quien dirige", () => {
  beforeEach(() => useAuthStore.setState({ perfil: SUPERVISOR }))

  it("abre con lo suyo y «Responsable» deja ver al equipo, diciendo de quién es", async () => {
    montar(() => [act_("a", AHORA, { responsable_id: "p2" })])
    await screen.findByText(/Persona a$/)
    expect(consultas[0].get("responsable_id")).toBe("p1")
    await elegirOpcion("Responsable", "Todo el equipo")
    await waitFor(() => expect(consultas).toHaveLength(2))
    expect(consultas[1].get("responsable_id")).toBeNull()
    expect(consultas[1].get("pendientes")).toBe("true")
    await screen.findByText(/Persona a$/)
    expect(fila("a").getByText(/María Paz/)).toBeTruthy()
  })

  it("completar la de otra persona ofrece solo las ventas de esa persona", async () => {
    const venta = (id: string, ejecutivo_id: string) =>
      ({ ...OPORTUNIDAD, id, nombre: `Venta ${id}`, contacto_id: "c-a", ejecutivo_id })
    const s = montar(() => [act_("a", AHORA, { responsable_id: "p2" })], {
      rutas: { "GET /oportunidades": () => ({ json: [venta("o1", "p2"), venta("o2", "p3")] }) },
    })
    await screen.findByText(/Persona a$/)
    await yaLoHice("a")
    await pulsar("Le interesa")
    expect(s.de("POST", "/mi-dia/registrar")[0].cuerpo!.oportunidad_id).toBe("o1")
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
    await elegirPestana("Hechas")
    expect(direccion()).toBe("/agenda/actividades?responsable=equipo&tab=hechas")
  })

  it("si no cargan los nombres, la de otra persona lo dice", async () => {
    vi.mocked(listPerfiles).mockRejectedValueOnce(new Error("x"))
    montar(() => [act_("a", AHORA, { responsable_id: "p2" }), act_("b", AHORA)], {
      ruta: "/agenda/actividades?responsable=equipo",
    })
    await screen.findByText(/Persona a$/)
    expect(fila("a").getByText(/De otra persona/)).toBeTruthy()
    expect(fila("b").queryByText(/De otra persona/)).toBeNull()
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
    await screen.findByText(/Persona b$/)
    await lenta.llega({ json: [act_("a", AHORA)] })
    expect(screen.queryByText(/Persona a$/)).toBeNull()
  })

  it("sin nada pendiente de otra persona no dice «No tienes»", async () => {
    montar(() => [])
    await screen.findByText("No tienes nada por hacer.")
    await elegirOpcion("Responsable", "María Paz")
    expect(await screen.findByText("Nada por hacer")).toBeTruthy()
    expect(screen.queryByText("No tienes nada por hacer.")).toBeNull()
  })

  it("el enlace de una sugerencia puede ser de alguien del equipo: abre con todos", async () => {
    montar(() => [], { ruta: "/agenda/actividades?actividad=x" })
    await waitFor(() => expect(consultas).toHaveLength(1))
    expect(consultas[0].get("responsable_id")).toBeNull()
  })
})

it("un vendedor con «responsable=equipo» ve lo suyo", async () => {
  montar(() => [act_("a", AHORA)], { ruta: "/agenda/actividades?responsable=equipo" })
  await screen.findByText(/Persona a$/)
  expect(consultas.map(String)).toEqual(["pendientes=true&responsable_id=p1"])
  expect(screen.queryByRole("combobox", { name: "Responsable" })).toBeNull()
})

describe("«Hechas»", () => {
  it("la pestaña va en la dirección, y «atrás» vuelve", async () => {
    montar(() => [act_("a", AHORA), hecha("b")])
    await screen.findByText(/Persona a$/)
    await elegirPestana("Hechas")
    expect(direccion()).toBe("/agenda/actividades?tab=hechas")
    expect(await screen.findByRole("table")).toBeTruthy()
    await act(async () => void fireEvent.click(screen.getByTestId("direccion")))
    expect(direccion()).toBe("/agenda/actividades")
    expect(screen.queryByRole("table")).toBeNull()
  })

  it("el enlace abre la tabla del mes, con lo hecho", async () => {
    montar(() => [hecha("a")], { ruta: "/agenda/actividades?tab=todas" })
    const tabla = within(await screen.findByRole("table"))
    expect(tabla.getByText(/Persona a$/)).toBeTruthy()
    expect(tabla.getByRole("columnheader", { name: "Cuándo" })).toBeTruthy()
    expect(consultas.map(String)).toEqual(["mes=2026-03&responsable_id=p1"])
    expect(document.body.textContent).not.toMatch(/report/i)
  })

  it("quien dirige ve al equipo, como antes; lo que elige vale para las dos", async () => {
    useAuthStore.setState({ perfil: SUPERVISOR })
    montar(() => [hecha("a")], { ruta: "/agenda/actividades?tab=todas" })
    await screen.findByRole("table")
    const delMes = () => consultas.filter((q) => q.has("mes"))
    expect(delMes()[0].get("responsable_id")).toBeNull()
    await elegirOpcion("Responsable", "María Paz")
    await waitFor(() => expect(delMes()).toHaveLength(2))
    expect(delMes()[1].get("responsable_id")).toBe("p2")
    await elegirPestana("Por hacer")
    expect(consultas.at(-1)!.get("pendientes")).toBe("true")
    expect(consultas.at(-1)!.get("responsable_id")).toBe("p2")
  })

  it("el tipo aplica a las dos", async () => {
    montar(() => [
      act_("a", AHORA), act_("b", AHORA, { tipo: "visita" }), hecha("c"), hecha("d", { tipo: "visita" }),
    ])
    await screen.findByText(/Persona a$/)
    await elegirOpcion("Tipo", "Visita")
    expect(screen.queryByText(/Persona a$/)).toBeNull()
    expect(screen.getByText(/Persona b$/)).toBeTruthy()
    await elegirPestana("Hechas")
    const tabla = within(await screen.findByRole("table"))
    expect(tabla.queryByText(/Persona c$/)).toBeNull()
    expect(tabla.getByText(/Persona d$/)).toBeTruthy()
  })

  it("si no se pudo leer, no dice que no hay actividades", async () => {
    montar(sinRed, { ruta: "/agenda/actividades?tab=todas" })
    expect(await screen.findByText("No se pudieron cargar las actividades")).toBeTruthy()
    expect(screen.queryByText(/No hay actividades/)).toBeNull()
  })

  it("solo lo ya hecho en ese mes, con la respuesta", async () => {
    montar(() => [
      act_("falta", AHORA), hecha("a", { resultado: "le_interesa" }),
      hecha("b", { resultado: "no_contesto", tipo: "visita" }), hecha("c"),
      // Estaba para este mes y se hizo en el anterior.
      hecha("antes", { reportada_en: "2026-02-20T14:00:00Z" }),
    ], { ruta: "/agenda/actividades?tab=todas" })
    const filas = (await screen.findAllByRole("row")).slice(1).map((f) => f.textContent)
    expect(filas).toHaveLength(3)
    expect(filas[0]).toMatch(/Persona a.*Le interesa/)
    expect(filas[1]).toMatch(/Persona b.*No asistió/)
    expect(screen.queryByRole("combobox", { name: "Estado" })).toBeNull()
  })

  it("sin respuesta, la nota; y para qué era, también si la creó una persona", async () => {
    montar(() => [hecha("a", { feedback: "Quedó en avisar", comentario: "Mandar precios" })], { ruta: "/agenda/actividades?tab=hechas" })
    const fila1 = (await screen.findAllByRole("row"))[1]
    expect(within(fila1).getAllByText("Quedó en avisar").length).toBeGreaterThan(0)
    expect(within(fila1).getByText("Mandar precios")).toBeTruthy()
    expect(within(fila1).queryByText("—")).toBeNull()
  })

  it("un rango va con la hora de la empresa", async () => {
    setRegional({ ...ECUADOR, zona_horaria: "Asia/Tokyo" })
    montar(() => [hecha("a")], { ruta: "/agenda/actividades?tab=todas" })
    await screen.findByRole("table")
    escribir("Desde", "2026-03-01")
    escribir("Hasta", "2026-03-10")
    await pulsar("Aplicar")
    await waitFor(() => expect(consultas.at(-1)!.get("desde")).toBe("2026-03-01T00:00:00+09:00"))
    expect(consultas.at(-1)!.get("hasta")).toBe("2026-03-10T23:59:59.999+09:00")
  })
})

describe("la tarjeta", () => {
  it("dice a quién, qué y cuándo, sin aviso fijo de Google Calendar", async () => {
    setRegional({ ...ECUADOR, zona_horaria: "Asia/Tokyo" })
    const s = montar(() => [
      act_("a", "2026-03-09T01:00:00Z", { comentario: "Pidió precios" }),
      act_("b", "2026-03-12T01:00:00Z", { tipo: "visita", feedback: "Ver el local" }),
      act_("c", "2026-03-12T02:00:00Z", { contacto_nombre: null, contacto_id: null }),
    ], { rutas: { "GET /google/estado-calendar": () => ({ json: { conectado: false } }) } })
    await screen.findByText("Llama a Persona a")
    expect(fila("a").getByText("Atrasada 1 día · lun 9, 10:00")).toBeTruthy()
    expect(fila("a").getByText("Pidió precios")).toBeTruthy()
    expect(screen.getByText("Visita a Persona b")).toBeTruthy()
    expect(fila("b").getByText("El jueves 12 de marzo, 10:00")).toBeTruthy()
    expect(fila("b").getByText("Ver el local")).toBeTruthy()
    expect(screen.getByText("Llamada sin contacto")).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/Google/)
    expect(s.de("GET", "/google/estado-calendar")).toHaveLength(0)
  })

  it("una tarea interna dice qué es y basta «Ya quedó»", async () => {
    const s = montar(() => [act_("a", AHORA, { tipo: "tarea_interna", contacto_id: null, contacto_nombre: null, comentario: "Pagar la licencia" })])
    expect(await screen.findAllByText("Pagar la licencia")).toHaveLength(1)
    await pulsar("Ya lo hice: Pagar la licencia")
    await pulsar("Ya quedó")
    expect(s.de("POST", "/mi-dia/registrar")[0].cuerpo).toEqual({ id: expect.any(String), actividad_id: "a" })
  })

  it("Llamar y WhatsApp con el teléfono que vino en la lista; después pregunta cómo te fue", async () => {
    const s = montar(() => [act_("a", AHORA, { contacto_telefono: "0991234567", tipo: "visita" }), act_("b", AHORA)])
    await screen.findByText(/Persona a$/)
    expect(fila("b").queryByRole("link", { name: /^Llamar a/ })).toBeNull()
    expect(fila("a").getByRole("link", { name: "Llamar a Persona a" }).getAttribute("href")).toMatch(/^tel:/)
    await act(async () => void fireEvent.click(fila("a").getByRole("link", { name: "WhatsApp de Persona a" })))
    await pulsar("Le interesa")
    expect(s.de("POST", "/mi-dia/registrar")[0].cuerpo).toMatchObject({ actividad_id: "a", tipo: "whatsapp" })
    expect(s.llamadas.filter((l) => l.ruta.startsWith("/contactos"))).toEqual([])
  })

  it("«Cambiar fecha» la mueve de grupo, a la hora de la empresa", async () => {
    setRegional({ ...ECUADOR, zona_horaria: "Asia/Tokyo" })
    let filas = [act_("a", "2026-03-09T01:00:00Z")]
    const s = montar(() => filas, {
      rutas: { "PATCH /actividades/a": (c) => { filas = [act_("a", String(c!.programada_para))]; return { json: filas[0] } } },
    })
    await screen.findByText(/Persona a$/)
    await pulsar("Cambiar fecha: Llama a Persona a")
    escribir("Día", "2026-03-12")
    escribir(/^Hora/, "15:30")
    await pulsar("Guardar")
    expect(s.de("PATCH", "/actividades/a")[0].cuerpo).toEqual({ programada_para: "2026-03-12T15:30:00+09:00" })
    expect(toast.success).toHaveBeenCalledWith("Listo, quedó para el jueves 12 de marzo, 15:30.")
    expect(personas(await grupo("Próximas"))).toEqual(["Persona a"])
    // El foco no se va con ella al otro grupo; el suyo quedó vacío, así que pasa al título.
    expect(document.activeElement?.tagName).toBe("H1")
  })

  it("sin hora, o con una que ya pasó, lo dice y no guarda", async () => {
    const s = montar(() => [act_("a", AHORA)])
    await screen.findByText(/Persona a$/)
    await pulsar("Cambiar fecha: Llama a Persona a")
    escribir("Día", "2026-03-09")
    await pulsar("Guardar")
    expect(screen.getByRole("alert").textContent).toBe("Ese momento ya pasó. Elige otro.")
    escribir(/^Hora/, "")
    await pulsar("Guardar")
    expect(screen.getByRole("alert").textContent).toBe("Elige qué día y a qué hora.")
    expect(s.de("PATCH", "/actividades/a")).toHaveLength(0)
  })

  it("la de un cliente nuevo no se cambia de fecha", async () => {
    montar(() => [act_("a", "2026-03-10T13:00:00Z", { tipo: "atender_lead" })])
    await screen.findByText("Atiende a Persona a")
    expect(fila("a").getByText(/^Espera hace/)).toBeTruthy()
    expect(fila("a").queryByRole("button", { name: /^Cambiar fecha/ })).toBeNull()
    expect(fila("a").getByRole("button", { name: /^Ya lo hice/ })).toBeTruthy()
  })

  it("una videollamada con enlace deja unirse", async () => {
    montar(() => [act_("a", AHORA, { tipo: "videollamada", google_meet_url: "https://meet.ejemplo.test/x" })])
    expect((await screen.findByRole("link", { name: "Unirse: Reúnete con Persona a" })).getAttribute("href")).toBe("https://meet.ejemplo.test/x")
  })
})

describe("un envío sin respuesta", () => {
  it("al salir de «Cambiar fecha» se vuelve a leer: quizá sí se guardó", async () => {
    const s = montar(() => [act_("a", AHORA)], {
      rutas: { "PATCH /actividades/a": () => { throw new TypeError("Failed to fetch") } },
    })
    await screen.findByText("Llama a Persona a")
    await pulsar("Cambiar fecha: Llama a Persona a")
    await pulsar("Guardar")
    await pulsar("Cancelar")
    await waitFor(() => expect(s.de("GET", "/actividades")).toHaveLength(2))
  })

  it("y al salir de «Nueva actividad»", async () => {
    const s = montar(() => [], {
      rutas: {
        "GET /contactos": rutaContactos([{ id: "c1", nombre_completo: "Inés Paz" }] as never),
        "POST /actividades": () => { throw new TypeError("Failed to fetch") },
      },
    })
    await pulsar("Nueva actividad")
    await elegirContacto("Inés Paz")
    escribir(/^Hora/, "23:30")
    await pulsar("Agendar")
    const antes = s.de("GET", "/actividades").length
    await pulsar("Cancelar")
    await pulsar("Salir")
    await waitFor(() => expect(s.de("GET", "/actividades")).toHaveLength(antes + 1))
  })
})

it("«Hechas»: las fechas quedan detrás de «Más filtros» en el teléfono", async () => {
  montar(() => [], { ruta: "/agenda/actividades?tab=hechas" })
  const desde = () => screen.getByLabelText("Desde").parentElement!.className
  expect(desde()).toContain("max-sm:hidden")
  await pulsar("Más filtros")
  expect(desde()).not.toContain("max-sm:hidden")
})
