import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { BrowserRouter } from "react-router-dom"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { AppRoutes } from "@/App"
import { ThemeProvider } from "@/components/theme-provider"
import { ApiError } from "@/lib/api-client"
import { reiniciarModulos } from "@/lib/modulos-store"
import { reiniciarPuestaEnMarcha } from "@/lib/puesta-en-marcha-store"
import { useAuthStore } from "@/store/auth-store"
import { estadoPuesta } from "@/test/puesta-en-marcha"
import { sinRegional } from "@/test/regional"
import type { EtapaPipeline } from "@/types/etapa-pipeline"
import type { Perfil } from "@/types/perfil"
import type { EstadoPuestaEnMarcha, RespuestasUso } from "@/types/puesta-en-marcha"

const apiFetch = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiFetch,
}))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }))
vi.mock("sonner", () => ({ toast, Toaster: () => null }))
// Al salir del asistente se vuelve al inicio, que pide datos que esta prueba no simula.
vi.mock("@/pages/HomePage", () => ({ HomePage: () => <p>pagina inicio</p> }))

type Fila = Record<string, unknown>
type Causa = { id: string; nombre: string }

const etapa = (codigo: string, nombre: string, orden: number, extra: Partial<EtapaPipeline> = {}): EtapaPipeline => ({
  id: `id-${codigo}`, organizacion_id: "o", codigo, nombre, orden, probabilidad_cierre_default_pct: orden * 10,
  umbral_alerta_horas: 10, exige_proxima_actividad: true, max_dias_en_etapa: 6, activa: true, tono: "temprana",
  reemplazada_por: null, se_entra_cuando: null, se_avanza_cuando: null, se_pierde_cuando: null, quien_responde: null,
  conversion_esperada_pct: null, meta_semanal: null, nivel_datos: "no", datos_obligatorios: [],
  nivel_proxima_actividad: "avisa", ...extra,
})
const CIERRES = [
  etapa("cierre_ganado", "Ganado", 90, { tono: "ganado", umbral_alerta_horas: null }),
  etapa("cierre_perdido", "Perdido", 91, { tono: "perdido", umbral_alerta_horas: null }),
]
type Clave = "recomendado" | "clasico"
type Plantilla = { nombre: string; descripcion: string; horas_habiles: boolean; etapas: [string, string][] }
const PLANTILLAS: Record<Clave, Plantilla> = {
  recomendado: {
    nombre: "Recomendado", descripcion: "Acompaña a cada cliente.", horas_habiles: true,
    etapas: [["potencial", "Potencial"], ["contactado", "Contactado"]],
  },
  clasico: {
    nombre: "Clásico", descripcion: "Pasos generales de venta.", horas_habiles: false,
    etapas: [["clasificacion", "Clasificación"], ["propuesta", "Propuesta"]],
  },
}
const etapasDe = (clave: Clave) => [...PLANTILLAS[clave].etapas.map(([c, n], i) => etapa(c, n, i + 1)), ...CIERRES]
const USO: RespuestasUso = { equipo: "equipo", cobro: ["mes"], proveedores: false, clientes: ["empresas"], origen: ["web"] }

let puesta: EstadoPuestaEnMarcha
let config: Fila
let etapas: EtapaPipeline[]
let causas: Causa[]
let oportunidades: number
let reglas: { evento: string; etapa_destino: string | null }[]
/** Fallos por «MÉTODO ruta», en orden. Con `alGuardar` el cambio sí quedó: solo se perdió la respuesta. */
let fallos: Record<string, { error: Error; alGuardar?: boolean }[]>

const DEMORA_MS = 3

const enviados = (metodo: string, ruta: string | RegExp) =>
  apiFetch.mock.calls
    .filter(([path, init]) =>
      (typeof ruta === "string" ? path === ruta : ruta.test(String(path))) &&
      ((init as RequestInit | undefined)?.method ?? "GET") === metodo)
    .map(([path, init]) => [path, JSON.parse(String((init as RequestInit | undefined)?.body ?? "null"))] as [string, Fila])
const url = () => window.location.pathname + window.location.search
const pulsar = (name: string | RegExp) => {
  const boton = screen.getByRole("button", { name })
  boton.focus()
  fireEvent.click(boton)
}
const continuar = () => pulsar("Guardar y continuar")
const escribir = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } })
const titulo = (name: string) => screen.findByRole("heading", { level: 2, name })
const metodo = (name: string | RegExp) => screen.getByRole("radio", { name })
const elegido = (name: string | RegExp) => metodo(name).getAttribute("aria-checked") === "true"
const abrir = (nombre: string) => pulsar(new RegExp(`^\\d+\\D*${nombre}`))
const editor = (nombre: string) => within(screen.getByRole("region", { name: nombre }))

const TITULOS = ["Con qué etapas empiezas", "Tus etapas", "Qué quieres que prometIO haga solo", "Por qué se pierden las ventas"]

async function montar(parte = 1) {
  window.history.replaceState(null, "", `/puesta-en-marcha?paso=proceso${parte > 1 ? `&parte=${parte}` : ""}`)
  useAuthStore.setState({
    session: { user: { id: "p1" } } as never,
    user: { id: "p1" } as never,
    perfil: {
      id: "p1", organizacion_id: "org-1", equipo: "administrativo", nombre_completo: "Ana", email: "a@x.com", rol_ventas: null,
    } as Perfil,
    loading: false,
  })
  const vista = render(
    <ThemeProvider defaultTheme="light" storageKey="test-theme">
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </ThemeProvider>,
  )
  await titulo(TITULOS[parte - 1])
  // El armazón es un <form>: dentro no cabe otro.
  expect(document.querySelector("form form")).toBeNull()
  return vista
}

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => {}
  Element.prototype.scrollIntoView ??= () => {}
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.matchMedia ??= ((media: string) => ({
    matches: false, media, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
})

beforeEach(() => {
  apiFetch.mockReset()
  Object.values(toast).forEach((f) => f.mockReset())
  sinRegional()
  reiniciarModulos()
  reiniciarPuestaEnMarcha()
  puesta = estadoPuesta({}, { respuestas: USO })
  config = {
    pais: "EC", moneda: "USD", formato_numeros: "coma", horas_habiles: true, lead_horario_inicio: 8, lead_horario_fin: 18,
    resumen_diario: false, contrato_al_ganar: false,
  }
  etapas = etapasDe("recomendado")
  causas = [{ id: "c1", nombre: "Precio" }, { id: "c2", nombre: "Sin respuesta" }]
  oportunidades = 0
  reglas = []
  fallos = {}
  apiFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    await new Promise((resolve) => setTimeout(resolve, DEMORA_MS))
    const verbo = init?.method ?? "GET"
    const cuerpo = (init?.body ? JSON.parse(String(init.body)) : {}) as Fila
    const fallo = fallos[`${verbo} ${path}`]?.shift()
    if (fallo && !fallo.alGuardar) throw fallo.error
    const respuesta = atender(verbo, path, cuerpo)
    if (fallo) throw fallo.error
    return respuesta
  })
})

function atender(verbo: string, path: string, cuerpo: Fila): unknown {
  const id = path.split("/")[3]
  if (path === "/config/general") return (config = { ...config, ...cuerpo })
  if (path === "/config/etapas-pipeline/metodos") {
    const propias = etapas.filter((e) => !e.codigo.startsWith("cierre_")).map((e) => e.codigo).join()
    return Object.entries(PLANTILLAS).map(([clave, p]) => ({
      ...p, clave, etapas: p.etapas.map(([, n]) => n), actual: p.etapas.map(([c]) => c).join() === propias,
    }))
  }
  if (path === "/config/etapas-pipeline/metodo") return (etapas = etapasDe(cuerpo.metodo as Clave))
  if (path === "/config/etapas-pipeline") return etapas
  if (path === "/config/reglas-etapa") return reglas
  if (path.endsWith("/uso")) return { oportunidades, usada: oportunidades > 0 }
  if (path.startsWith("/config/etapas-pipeline/")) {
    etapas = etapas.map((e) => (e.id === id ? { ...e, ...cuerpo } : e))
    return etapas.find((e) => e.id === id)
  }
  if (path.startsWith("/config/causas-perdida")) {
    if (verbo === "GET") return [...causas]
    if (verbo === "DELETE") return void (causas = causas.filter((c) => c.id !== id))
    const fila = { ...causas.find((c) => c.id === id), id: id ?? `c${causas.length + 1}`, ...cuerpo } as Causa
    causas = id ? causas.map((c) => (c.id === id ? fila : c)) : [...causas, fila]
    return fila
  }
  if (path === "/puesta-en-marcha") return puesta
  if (path === "/puesta-en-marcha/proceso") {
    return (puesta = estadoPuesta({ proceso: "listo" }, { respuestas: USO }))
  }
  return []
}

const APLICAR = "/config/etapas-pipeline/metodo"

describe("Tu proceso de venta: con qué etapas empiezas", () => {
  it("muestra los dos métodos con sus etapas y el actual marcado; seguir sin cambiarlo no escribe nada", async () => {
    await montar()
    expect(elegido(/Recomendado/)).toBe(true)
    expect(screen.getByText("Clasificación")).toBeTruthy()
    expect(screen.getByText("Potencial")).toBeTruthy()
    continuar()
    await titulo("Tus etapas")
    expect(url()).toBe("/puesta-en-marcha?paso=proceso&parte=2")
    expect(enviados("POST", APLICAR)).toEqual([])
    expect(enviados("PATCH", "/puesta-en-marcha/proceso")).toEqual([])
  })

  it("un método con etapas renombradas sigue siendo el actual", async () => {
    etapas = etapas.map((e) => (e.codigo === "potencial" ? { ...e, nombre: "Curiosos" } : e))
    await montar()
    expect(elegido(/Recomendado/)).toBe(true)
    expect(screen.queryByText("Ya ajustaste tus etapas")).toBeNull()
  })

  it("elegir otro pide confirmar; cancelar deja todo como estaba", async () => {
    await montar()
    fireEvent.click(metodo(/Clásico/))
    continuar()
    const dialogo = await screen.findByRole("dialog")
    expect(dialogo.textContent).toContain("se borran")
    expect(dialogo.textContent).toContain("Los campos que agregaste a tus ventas no se borran.")
    expect(dialogo.textContent).toContain("No se puede deshacer.")
    expect(dialogo.textContent).not.toContain("de una etapa a otra")
    fireEvent.click(within(dialogo).getByRole("button", { name: "Dejar mis etapas" }))
    await waitFor(() => expect(elegido(/Recomendado/)).toBe(true))
    expect(await screen.findByRole("button", { name: "Guardar y continuar" })).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Guardar y continuar" })))
    expect(url()).toBe("/puesta-en-marcha?paso=proceso")
    expect(enviados("POST", APLICAR)).toEqual([])
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("con una regla de «Mover de etapa sola», la pregunta dice que se puede apagar", async () => {
    reglas = [{ evento: "reunion_agendada", etapa_destino: "contactado" }]
    await montar()
    fireEvent.click(metodo(/Clásico/))
    continuar()
    expect((await screen.findByRole("dialog")).textContent).toContain(
      "Lo que movía ventas solo de una etapa a otra se apaga si esa etapa ya no existe.",
    )
  })

  it("si no se pudieron leer las reglas, también lo dice", async () => {
    fallos["GET /config/reglas-etapa"] = [{ error: new TypeError("Failed to fetch") }]
    await montar()
    fireEvent.click(metodo(/Clásico/))
    continuar()
    expect((await screen.findByRole("dialog")).textContent).toContain("Lo que movía ventas solo")
  })

  it("cada método se describe también con sus etapas", async () => {
    await montar()
    const descrito = (metodo(/Clásico/).getAttribute("aria-describedby") ?? "")
      .split(" ").map((id) => document.getElementById(id)?.textContent).join(" ")
    expect(descrito).toContain("Pasos generales de venta.")
    expect(descrito).toContain("Clasificación")
    expect(descrito).toContain("Propuesta")
  })

  it("si no se pudo comprobar si hay ventas, muestra los métodos, no deja cambiar y deja seguir", async () => {
    fallos["GET /config/etapas-pipeline/id-potencial/uso"] = [{ error: new TypeError("Failed to fetch") }]
    await montar()
    expect(
      screen.getByText(
        "No pudimos comprobar si ya tienes ventas, así que por ahora no puedes cambiar todas tus etapas de una vez.",
      ),
    ).toBeTruthy()
    expect(elegido(/Recomendado/)).toBe(true)
    expect(screen.getByText("Clasificación")).toBeTruthy()
    expect((metodo(/Clásico/) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(metodo(/Clásico/))
    continuar()
    await titulo("Tus etapas")
    expect(enviados("POST", APLICAR)).toEqual([])
  })

  const USO_POTENCIAL = "GET /config/etapas-pipeline/id-potencial/uso"
  const pulsarReintentar = () => {
    const reintentar = screen.getByRole("button", { name: "Reintentar" })
    reintentar.focus()
    fireEvent.click(reintentar)
  }

  it("«Reintentar» comprueba otra vez si hay ventas y deja elegir, con el foco en la opción de ahora", async () => {
    fallos[USO_POTENCIAL] = [{ error: new TypeError("Failed to fetch") }]
    await montar()
    pulsarReintentar()
    await waitFor(() => expect((metodo(/Clásico/) as HTMLButtonElement).disabled).toBe(false))
    expect(screen.queryByText(/No pudimos comprobar/)).toBeNull()
    expect(document.activeElement).toBe(metodo(/Recomendado/))
  })

  it("si vuelve a fallar, el aviso y el foco siguen en su sitio", async () => {
    fallos[USO_POTENCIAL] = [{ error: new TypeError("Failed to fetch") }, { error: new TypeError("Failed to fetch") }]
    await montar()
    pulsarReintentar()
    expect(screen.getByRole("button", { name: "Comprobando…" })).toBe(document.activeElement)
    expect(await screen.findByRole("button", { name: "Reintentar" })).toBe(document.activeElement)
    expect(screen.getByText(/No pudimos comprobar/)).toBeTruthy()
  })

  it("si al reintentar resulta que hay ventas, el foco va a las etapas de ahora", async () => {
    fallos[USO_POTENCIAL] = [{ error: new TypeError("Failed to fetch") }]
    oportunidades = 1
    await montar()
    pulsarReintentar()
    const titulo3 = await screen.findByRole("heading", { name: "Las etapas que usas ahora" })
    expect(document.activeElement).toBe(titulo3)
  })

  it("al confirmar se aplica una vez y la parte siguiente trae las etapas nuevas", async () => {
    await montar()
    fireEvent.click(metodo(/Clásico/))
    continuar()
    fireEvent.click(await screen.findByRole("button", { name: "Reemplazar mis etapas" }))
    await titulo("Tus etapas")
    expect(enviados("POST", APLICAR)).toEqual([[APLICAR, { metodo: "clasico" }]])
    expect(screen.getByRole("button", { name: /Clasificación/ })).toBeTruthy()
    expect(screen.queryByRole("button", { name: /Potencial/ })).toBeNull()
  })

  it("si se perdió la respuesta pero sí se aplicó, sigue sin repetirlo", async () => {
    fallos[`POST ${APLICAR}`] = [{ error: new TypeError("Failed to fetch"), alGuardar: true }]
    await montar()
    fireEvent.click(metodo(/Clásico/))
    continuar()
    fireEvent.click(await screen.findByRole("button", { name: "Reemplazar mis etapas" }))
    await titulo("Tus etapas")
    expect(screen.getByRole("button", { name: /Clasificación/ })).toBeTruthy()
    expect(enviados("POST", APLICAR)).toHaveLength(1)
  })

  it("si falla y tampoco se puede releer, no deja repetir hasta saber qué quedó", async () => {
    fallos[`POST ${APLICAR}`] = [{ error: new TypeError("Failed to fetch"), alGuardar: true }]
    await montar()
    fallos["GET /config/etapas-pipeline/metodos"] = [{ error: new TypeError("Failed to fetch") }]
    fireEvent.click(metodo(/Clásico/))
    continuar()
    fireEvent.click(await screen.findByRole("button", { name: "Reemplazar mis etapas" }))
    const reintentar = await screen.findByRole("button", { name: "Reintentar" })
    expect(screen.queryByRole("radio")).toBeNull()
    fireEvent.click(reintentar)
    await titulo(TITULOS[0])
    expect(elegido(/Clásico/)).toBe(true)
    expect(enviados("POST", APLICAR)).toHaveLength(1)
  })

  it("si ya hay ventas cuando se aplica, muestra el motivo, relee y deja de ofrecerlo", async () => {
    await montar()
    oportunidades = 1
    fallos[`POST ${APLICAR}`] = [{ error: new ApiError(409, "Ya tienes oportunidades: edita tus etapas una por una.") }]
    fireEvent.click(metodo(/Clásico/))
    continuar()
    fireEvent.click(await screen.findByRole("button", { name: "Reemplazar mis etapas" }))
    expect((await screen.findByRole("alert")).textContent).toContain("Ya tienes oportunidades")
    await waitFor(() => expect(screen.queryByRole("radio")).toBeNull())
    continuar()
    await titulo("Tus etapas")
    expect(enviados("POST", APLICAR)).toHaveLength(1)
  })

  it("con ventas registradas no se ofrece cambiar, y dice por qué", async () => {
    oportunidades = 2
    await montar()
    expect(screen.queryByRole("radio")).toBeNull()
    expect(screen.getByText(/Ya tienes ventas registradas/)).toBeTruthy()
    expect(screen.getByText("Potencial")).toBeTruthy()
    expect(screen.queryByText("Clasificación")).toBeNull()
  })

  it("con etapas ajustadas lo dice, y seguir las conserva", async () => {
    etapas = etapas.filter((e) => e.codigo !== "contactado").concat(etapa("propia", "Visita", 3))
    await montar()
    expect(elegido(/Ya ajustaste tus etapas/)).toBe(true)
    expect(screen.getByText("Visita")).toBeTruthy()
    continuar()
    await titulo("Tus etapas")
    expect(enviados("POST", APLICAR)).toEqual([])
  })

  it("si la pantalla se va con la pregunta abierta, no se aplica ni queda «Guardando…»", async () => {
    window.history.replaceState(null, "", "/")
    await montar()
    window.history.pushState({ idx: 1 }, "", "/puesta-en-marcha?paso=proceso")
    fireEvent.click(metodo(/Clásico/))
    continuar()
    await screen.findByRole("dialog")
    const vista = screen.getByRole("dialog")
    expect(vista).toBeTruthy()
    act(() => useAuthStore.setState({ perfil: { ...useAuthStore.getState().perfil!, equipo: "ventas" } }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    act(() => useAuthStore.setState({ perfil: { ...useAuthStore.getState().perfil!, equipo: "administrativo" } }))
    window.history.replaceState(null, "", "/puesta-en-marcha?paso=proceso")
    act(() => window.dispatchEvent(new PopStateEvent("popstate", { state: {} })))
    await titulo(TITULOS[0])
    expect(await screen.findByRole("button", { name: "Guardar y continuar" })).toBeTruthy()
    expect(enviados("POST", APLICAR)).toEqual([])
  })
})

describe("Tu proceso de venta: tus etapas", () => {
  it("dice las horas hábiles tal cual, sin ordenar, sin reglas ni metas", async () => {
    await montar(2)
    expect(screen.getByRole("button", { name: /Potencial.*Avisa a las 10 horas hábiles sin actividad/ })).toBeTruthy()
    abrir("Potencial")
    expect(editor("Potencial").getByLabelText<HTMLInputElement>("Aviso sin actividad (horas hábiles)").value).toBe("10")
    expect(screen.queryByRole("button", { name: /^(Subir|Bajar|Quitar)/ })).toBeNull()
    expect(screen.queryByRole("group", { name: "Automatiza" })).toBeNull()
    expect(screen.queryByLabelText("Meta por semana")).toBeNull()
    expect(document.querySelector("form form")).toBeNull()
  })

  it("manda solo las etapas que cambiaron", async () => {
    await montar(2)
    abrir("Contactado")
    escribir(editor("Contactado").getByLabelText("Aviso sin actividad (horas hábiles)"), "24")
    expect(screen.getByText("Sin guardar")).toBeTruthy()
    continuar()
    await titulo(TITULOS[2])
    expect(enviados("PATCH", /^\/config\/etapas-pipeline\//)).toEqual([
      ["/config/etapas-pipeline/id-contactado", { umbral_alerta_horas: 24 }],
    ])
    expect(enviados("PATCH", "/puesta-en-marcha/proceso")).toEqual([])
  })

  it("si una falla se queda con su error, y al reintentar no se repite la guardada", async () => {
    fallos["PATCH /config/etapas-pipeline/id-contactado"] = [{ error: new ApiError(503, "Sin servicio.") }]
    await montar(2)
    abrir("Potencial")
    escribir(editor("Potencial").getByLabelText("Quién responde"), "Marketing")
    abrir("Contactado")
    escribir(editor("Contactado").getByLabelText("Quién responde"), "Ventas")
    continuar()
    const aviso = await screen.findByRole("alert")
    expect(aviso.textContent).toContain("«Contactado»: Sin servicio.")
    expect(aviso.textContent).not.toContain("«Potencial»")
    expect(editor("Contactado").getByLabelText<HTMLInputElement>("Quién responde").value).toBe("Ventas")
    continuar()
    await titulo(TITULOS[2])
    expect(enviados("PATCH", /^\/config\/etapas-pipeline\//).map(([ruta]) => ruta.split("-").pop())).toEqual([
      "potencial", "contactado", "contactado",
    ])
  })

  it("si se perdió la respuesta pero sí se guardó, sigue sin error ni repetirla", async () => {
    fallos["PATCH /config/etapas-pipeline/id-contactado"] = [{ error: new TypeError("Failed to fetch"), alGuardar: true }]
    await montar(2)
    abrir("Contactado")
    escribir(editor("Contactado").getByLabelText("Quién responde"), "Ventas")
    continuar()
    await titulo(TITULOS[2])
    expect(enviados("PATCH", "/config/etapas-pipeline/id-contactado")).toHaveLength(1)
  })

  it("un dato mal escrito se marca en su campo, abre su etapa y no se envía nada", async () => {
    await montar(2)
    abrir("Contactado")
    escribir(editor("Contactado").getByLabelText("Nombre de la etapa"), " potenciál ")
    abrir("Contactado")
    continuar()
    expect(await screen.findByText("Ya existe una etapa con ese nombre.")).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(editor("Contactado").getByLabelText("Nombre de la etapa")))
    expect(screen.getAllByRole("alert")).toHaveLength(1)
    expect(enviados("PATCH", /^\/config\/etapas-pipeline\//)).toEqual([])
  })

  it("dos etapas que se intercambian el nombre: lo explica en las dos y no envía nada; al corregir una, se quita", async () => {
    await montar(2)
    abrir("Potencial")
    abrir("Contactado")
    escribir(editor("Potencial").getByLabelText("Nombre de la etapa"), "Contactado")
    escribir(editor("Contactado").getByLabelText("Nombre de la etapa"), "Potencial")
    continuar()
    expect(await screen.findAllByText(/Ese nombre todavía lo tiene otra etapa/)).toHaveLength(2)
    await waitFor(() => expect(document.activeElement).toBe(editor("Potencial").getByLabelText("Nombre de la etapa")))
    expect(enviados("PATCH", /^\/config\/etapas-pipeline\//)).toEqual([])
    escribir(editor("Potencial").getByLabelText("Nombre de la etapa"), "Curioso")
    expect(screen.queryByText(/Ese nombre todavía/)).toBeNull()
    continuar()
    await titulo(TITULOS[2])
    // Primero la que deja libre el nombre que la otra toma.
    expect(enviados("PATCH", /^\/config\/etapas-pipeline\//)).toEqual([
      ["/config/etapas-pipeline/id-potencial", { nombre: "Curioso" }],
      ["/config/etapas-pipeline/id-contactado", { nombre: "Potencial" }],
    ])
  })

  it("un nombre que rechaza el servidor se marca en su campo", async () => {
    fallos["PATCH /config/etapas-pipeline/id-contactado"] = [
      { error: new ApiError(409, "Ya existe una etapa con ese nombre.") },
    ]
    await montar(2)
    abrir("Contactado")
    escribir(editor("Contactado").getByLabelText("Nombre de la etapa"), "Llamado")
    continuar()
    expect(await screen.findByText("Ya existe una etapa con ese nombre.")).toBeTruthy()
    const nombre = editor("Contactado").getByLabelText<HTMLInputElement>("Nombre de la etapa")
    await waitFor(() => expect(document.activeElement).toBe(nombre))
    expect(nombre.value).toBe("Llamado")
    expect(screen.getAllByRole("alert")).toHaveLength(1)
  })

  it("lo que se escribe mientras guarda no se pierde: se queda en la pantalla", async () => {
    await montar(2)
    abrir("Contactado")
    escribir(editor("Contactado").getByLabelText("Quién responde"), "Ventas")
    continuar()
    escribir(editor("Contactado").getByLabelText("Quién responde"), "Ventas y Ana")
    await screen.findByRole("button", { name: "Guardar y continuar" })
    expect(url()).toContain("parte=2")
    expect(editor("Contactado").getByLabelText<HTMLInputElement>("Quién responde").value).toBe("Ventas y Ana")
    continuar()
    await titulo(TITULOS[2])
    expect(etapas.find((e) => e.codigo === "contactado")?.quien_responde).toBe("Ventas y Ana")
  })

  it("enlaza a la pantalla completa, y con cambios avisa antes de salir", async () => {
    await montar(2)
    const enlace = screen.getByRole("link", { name: "Agregar, quitar u ordenar etapas" })
    expect(enlace.getAttribute("href")).toBe("/configuracion/etapas?volver=puesta-en-marcha")
    abrir("Contactado")
    escribir(editor("Contactado").getByLabelText("Quién responde"), "Ventas")
    fireEvent.click(enlace)
    expect(await screen.findByRole("dialog", { name: "¿Salir sin guardar?" })).toBeTruthy()
    expect(url()).toContain("/puesta-en-marcha")
  })
})

describe("Tu proceso de venta: qué quieres que haga solo", () => {
  const resumen = () => screen.getByRole("checkbox", { name: "Enviar un resumen diario por correo" })
  const contrato = () => screen.getByRole("checkbox", { name: "Al ganar una venta, marcar a la persona como cliente y pedir el contrato" })
  const marcada = (el: HTMLElement) => el.getAttribute("aria-checked") === "true"

  it("llegan con la propuesta, que no se envía hasta continuar", async () => {
    await montar(3)
    expect(marcada(resumen())).toBe(true)
    expect(marcada(contrato())).toBe(true)
    expect(enviados("PATCH", "/config/general")).toEqual([])
    fireEvent.click(contrato())
    continuar()
    await titulo(TITULOS[3])
    expect(enviados("PATCH", "/config/general")).toEqual([["/config/general", { resumen_diario: true }]])
  })

  it("ya guardada esta parte, volver a ella muestra lo guardado aunque el paso no esté confirmado", async () => {
    await montar(3)
    fireEvent.click(resumen())
    fireEvent.click(contrato())
    continuar()
    await titulo(TITULOS[3])
    act(() => window.history.back())
    await titulo(TITULOS[2])
    expect(marcada(resumen())).toBe(false)
    expect(marcada(contrato())).toBe(false)
    expect(enviados("PATCH", "/config/general")).toEqual([])
  })

  it("con el paso ya confirmado muestra lo guardado, no la propuesta", async () => {
    puesta = estadoPuesta({ proceso: "listo" }, { respuestas: USO })
    config.contrato_al_ganar = true
    await montar(3)
    expect(marcada(resumen())).toBe(false)
    expect(marcada(contrato())).toBe(true)
    continuar()
    await titulo(TITULOS[3])
    expect(enviados("PATCH", "/config/general")).toEqual([])
  })

  it("si el horario no deja salir el resumen, avisa y lleva al paso que lo cambia, sin perder lo marcado", async () => {
    config.lead_horario_fin = 8
    await montar(3)
    expect(screen.getByText(/tu horario de atención a clientes nuevos termina a las 8:00/)).toBeTruthy()
    const enlace = screen.getByRole("link", { name: "Tus clientes nuevos" })
    expect(enlace.getAttribute("href")).toBe("/puesta-en-marcha?paso=leads")
    fireEvent.click(contrato())
    fireEvent.click(enlace)
    expect(await screen.findByRole("dialog", { name: "¿Salir sin guardar?" })).toBeTruthy()
    expect(url()).toBe("/puesta-en-marcha?paso=proceso&parte=3")
  })
})

describe("Tu proceso de venta: por qué se pierden las ventas", () => {
  const lista = () => screen.getByRole("region", { name: "Tus causas" })
  const nueva = () => screen.getByLabelText<HTMLInputElement>("Agregar una causa")

  it("es la última: continuar confirma el paso", async () => {
    await montar(4)
    pulsar("Continuar")
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=meta"))
    expect(enviados("PATCH", "/puesta-en-marcha/proceso")).toEqual([["/puesta-en-marcha/proceso", { estado: "confirmado" }]])
  })

  it("agrega con Enter, sin enviar el paso, y no repite un nombre", async () => {
    await montar(4)
    escribir(nueva(), " PRECIO ")
    fireEvent.keyDown(nueva(), { key: "Enter" })
    expect(await screen.findByText("Ya tienes una causa con ese nombre.")).toBeTruthy()
    expect(enviados("POST", "/config/causas-perdida")).toEqual([])
    escribir(nueva(), "Eligió a otro")
    nueva().focus()
    fireEvent.keyDown(nueva(), { key: "Enter" })
    expect(await within(lista()).findByText("Eligió a otro")).toBeTruthy()
    await waitFor(() => expect(nueva().value).toBe(""))
    await waitFor(() => expect(document.activeElement).toBe(nueva()))
    expect(enviados("POST", "/config/causas-perdida")).toEqual([["/config/causas-perdida", { nombre: "Eligió a otro" }]])
    expect(enviados("PATCH", "/puesta-en-marcha/proceso")).toEqual([])
  })

  it("renombra en la lista", async () => {
    await montar(4)
    pulsar("Cambiar el nombre de Precio")
    const campo = screen.getByLabelText<HTMLInputElement>("Nuevo nombre de Precio")
    await waitFor(() => expect(document.activeElement).toBe(campo))
    escribir(campo, "Muy caro")
    pulsar("Guardar")
    expect(await within(lista()).findByText("Muy caro")).toBeTruthy()
    expect(enviados("PATCH", "/config/causas-perdida/c1")).toEqual([["/config/causas-perdida/c1", { nombre: "Muy caro" }]])
  })

  it("una causa en uso muestra el motivo y se queda en la lista", async () => {
    const motivo = "Esta causa ya se usó en una venta perdida y no se puede borrar."
    fallos["DELETE /config/causas-perdida/c1"] = [{ error: new ApiError(409, motivo) }]
    await montar(4)
    pulsar("Quitar Precio")
    expect((await screen.findByRole("alert")).textContent).toBe(motivo)
    expect(within(lista()).getByText("Precio")).toBeTruthy()
    // Las demás sí se quitan.
    await screen.findByRole("button", { name: "Quitar Sin respuesta" })
    pulsar("Quitar Sin respuesta")
    await waitFor(() => expect(within(lista()).queryByText("Sin respuesta")).toBeNull())
    expect(causas).toEqual([{ id: "c1", nombre: "Precio" }])
  })

  it("si se perdió la respuesta pero sí se agregó, no queda error ni se repite", async () => {
    fallos["POST /config/causas-perdida"] = [{ error: new TypeError("Failed to fetch"), alGuardar: true }]
    await montar(4)
    escribir(nueva(), "Otro")
    pulsar("Agregar")
    expect(await within(lista()).findByText("Otro")).toBeTruthy()
    await waitFor(() => expect(nueva().value).toBe(""))
    expect(screen.queryByRole("alert")).toBeNull()
    expect(causas).toHaveLength(3)
  })

  const FALTA = "Agrega al menos una causa: hace falta para marcar una venta como perdida."

  it("sin ninguna causa no se confirma: lo dice y lleva al campo; con una sí", async () => {
    causas = []
    await montar(4)
    expect(screen.getAllByText(FALTA)).toHaveLength(1)
    pulsar("Continuar")
    expect((await screen.findByRole("alert")).textContent).toBe(FALTA)
    expect(document.activeElement).toBe(nueva())
    expect(enviados("PATCH", "/puesta-en-marcha/proceso")).toEqual([])
    escribir(nueva(), "Precio")
    pulsar("Agregar")
    await within(lista()).findByText("Precio")
    pulsar("Continuar")
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=meta"))
  })

  it("si fallaron el guardado y la relectura, vuelve a leer antes de repetir y no la agrega dos veces", async () => {
    await montar(4)
    fallos["POST /config/causas-perdida"] = [{ error: new TypeError("Failed to fetch"), alGuardar: true }]
    fallos["GET /config/causas-perdida"] = [{ error: new TypeError("Failed to fetch") }]
    escribir(nueva(), "Otro")
    pulsar("Agregar")
    expect((await screen.findByRole("alert")).textContent).toContain("Tampoco pudimos leer tu lista")
    await screen.findByRole("button", { name: "Agregar" })
    pulsar("Agregar")
    expect(await within(lista()).findByText("Otro")).toBeTruthy()
    await waitFor(() => expect(nueva().value).toBe(""))
    expect(enviados("POST", "/config/causas-perdida")).toHaveLength(1)
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("tras el doble fallo, si se cambió lo escrito por otra forma del mismo nombre, tampoco la repite", async () => {
    await montar(4)
    fallos["POST /config/causas-perdida"] = [{ error: new TypeError("Failed to fetch"), alGuardar: true }]
    fallos["GET /config/causas-perdida"] = [{ error: new TypeError("Failed to fetch") }]
    escribir(nueva(), "Otro")
    pulsar("Agregar")
    await screen.findByRole("alert")
    await screen.findByRole("button", { name: "Agregar" })
    escribir(nueva(), "OTRO")
    pulsar("Agregar")
    expect(await screen.findByText("Ya tienes una causa con ese nombre.")).toBeTruthy()
    expect(enviados("POST", "/config/causas-perdida")).toHaveLength(1)
  })

  it("tras quitar la última sin saber si se quitó, no confirma sin volver a leer", async () => {
    causas = [{ id: "c1", nombre: "Precio" }]
    await montar(4)
    fallos["DELETE /config/causas-perdida/c1"] = [{ error: new TypeError("Failed to fetch"), alGuardar: true }]
    fallos["GET /config/causas-perdida"] = [{ error: new TypeError("Failed to fetch") }]
    pulsar("Quitar Precio")
    await screen.findByRole("alert")
    await screen.findByRole("button", { name: "Quitar Precio" })
    pulsar("Continuar")
    await waitFor(() => expect(screen.getAllByText(FALTA).length).toBeGreaterThan(0))
    await screen.findByRole("button", { name: "Continuar" })
    expect(enviados("PATCH", "/puesta-en-marcha/proceso")).toEqual([])
  })

  it("no sigue con uno a medio escribir", async () => {
    await montar(4)
    escribir(nueva(), "Otro")
    pulsar("Continuar")
    expect(await screen.findByText(/Tienes una causa sin guardar/)).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Agregar" }))
    expect(enviados("PATCH", "/puesta-en-marcha/proceso")).toEqual([])
  })
})

describe("Volver desde Configuración", () => {
  async function abrirEtapas(busqueda: string) {
    const vista = await montar(2)
    vista.unmount()
    window.history.replaceState(null, "", `/configuracion/etapas${busqueda}`)
    render(
      <ThemeProvider defaultTheme="light" storageKey="test-theme">
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </ThemeProvider>,
    )
    await screen.findByRole("button", { name: /^\d+\D*Potencial/ })
  }
  const enlace = () => screen.queryByRole("link", { name: "Volver a la puesta en marcha" })

  it("lleva a la parte de las etapas, y con cambios sin guardar avisa antes", async () => {
    await abrirEtapas("?volver=puesta-en-marcha")
    expect(enlace()?.getAttribute("href")).toBe("/puesta-en-marcha?paso=proceso&parte=2")
    escribir(screen.getByLabelText("Cuando la venta se gana"), "Cliente nuevo")
    fireEvent.click(enlace()!)
    const dialogo = await screen.findByRole("dialog", { name: "¿Salir sin guardar?" })
    fireEvent.click(within(dialogo).getByRole("button", { name: "Salir sin guardar" }))
    await titulo("Tus etapas")
    expect(url()).toBe("/puesta-en-marcha?paso=proceso&parte=2")
  })

  it("sin `volver`, o con uno desconocido, no hay enlace", async () => {
    await abrirEtapas("")
    expect(enlace()).toBeNull()
  })

  it.each(["https://malo.example", "//malo.example", "/usuarios", "puesta-en-marcha/x"])("ignora «%s»", async (valor) => {
    await abrirEtapas(`?volver=${encodeURIComponent(valor)}`)
    expect(enlace()).toBeNull()
    expect(document.querySelector("a[href*='malo']")).toBeNull()
  })
})
