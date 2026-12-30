import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ProspeccionLinkedInPage } from "@/pages/ProspeccionLinkedInPage"
import { useAuthStore } from "@/store/auth-store"
import { escribir, servidor, VENDEDOR } from "@/test/mover"
import type { ProspeccionLinkedinAvance, ProspeccionLinkedinLead } from "@/types/prospeccion-linkedin"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }))

const AHORA = Date.parse("2026-12-30T15:00:00Z")
const hace = (minutos: number) => new Date(AHORA - minutos * 60_000).toISOString()

const NADA: ProspeccionLinkedinAvance = {
  estado: "nada",
  tipo: null,
  fase: null,
  porcentaje: 0,
  buscando: null,
  paso: null,
  pasos: null,
  revisados: 0,
  total: null,
  leads_nuevos: 0,
  mensaje: null,
  iniciada_por: null,
  iniciada_en: null,
  terminada_en: null,
}
const PERFILES: ProspeccionLinkedinAvance = {
  ...NADA,
  estado: "buscando",
  tipo: "criterios",
  fase: "perfiles",
  buscando: "Gerente de marketing",
  paso: 1,
  pasos: 2,
  iniciada_por: VENDEDOR.nombre_completo,
  iniciada_en: hace(0),
}
const revision = (hechos: number): ProspeccionLinkedinAvance => ({
  ...PERFILES,
  fase: "revision",
  porcentaje: 35 + Math.floor((65 * hechos) / 25),
  revisados: hechos,
  leads_nuevos: hechos,
  total: 25,
})
const TERMINADA: ProspeccionLinkedinAvance = {
  ...revision(25),
  estado: "terminada",
  porcentaje: 100,
  terminada_en: hace(-4),
}
const ANTERIOR: ProspeccionLinkedinAvance = {
  ...TERMINADA,
  leads_nuevos: 7,
  iniciada_en: hace(70),
  terminada_en: hace(66),
}
const RESPUESTA = {
  leads_nuevos: 25,
  perfiles_revisados: 25,
  criterios_usados: 2,
  proximo_intento_en: hace(-360),
}

const lead = (n: number, extra: Partial<ProspeccionLinkedinLead> = {}) =>
  ({ id: `l${n}`, nombre: `Persona ${n}`, estado: "nuevo", prioridad: 0, created_at: hace(-3), ...extra }) as ProspeccionLinkedinLead

type Respuesta = { status?: number; json: unknown }

const enZona = () =>
  expect(document.activeElement).toBe(screen.getByRole("group", { name: "Búsqueda en LinkedIn" }))

let avance: Respuesta | "sin red"
let horas: number
let leads: ProspeccionLinkedinLead[]
let filtrados: ProspeccionLinkedinLead[]
/** Si está, responde la lista en lugar de `leads` y `filtrados`. */
let lista: ((q: URLSearchParams) => Respuesta | Promise<Respuesta>) | null
let responder: (r: Respuesta | "sin red") => Promise<void>
let api: ReturnType<typeof servidor>

const AVANCE = "/prospeccion-linkedin/avance"
const consultas = () => api.de("GET", AVANCE).length
const lecturas = () => api.de("GET", "/prospeccion-linkedin/leads").length
const pasan = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const hay = (texto: string | RegExp) => expect(screen.getAllByText(texto).length).toBeGreaterThan(0)
const noHay = (texto: string | RegExp) => expect(screen.queryByText(texto)).toBeNull()
const deshabilitado = (nombre: string) =>
  (screen.getAllByRole("button", { name: nombre })[0] as HTMLButtonElement).disabled
/** «Buscar ahora» está arriba y también en la lista vacía: vale la primera. */
const pulsar = (nombre: string) =>
  act(async () => void fireEvent.click(screen.getAllByRole("button", { name: nombre })[0]))
const barra = () => screen.queryByRole("progressbar", { name: "Buscando en LinkedIn" }) as HTMLProgressElement | null

async function llega(a: ProspeccionLinkedinAvance) {
  avance = { json: a }
  await pasan(3_000)
}

async function abrir() {
  const vista = render(
    <MemoryRouter>
      <ProspeccionLinkedInPage />
    </MemoryRouter>,
  )
  await pasan(400)
  return vista
}

async function buscarEmpresa(nombre: string) {
  await pulsar("Buscar por empresa")
  escribir("Nombre de la empresa en LinkedIn", nombre)
  await pulsar("Buscar")
  await pasan(0)
}

function ocultar(oculta: boolean) {
  Object.defineProperty(document, "hidden", { configurable: true, value: oculta })
  document.dispatchEvent(new Event("visibilitychange"))
}

beforeEach(() => {
  vi.useFakeTimers({ now: AHORA })
  vi.clearAllMocks()
  localStorage.clear()
  useAuthStore.setState({ perfil: VENDEDOR })
  avance = { json: NADA }
  horas = 6
  leads = []
  filtrados = []
  lista = null
  const post = () =>
    new Promise<Respuesta>((ok, mal) => {
      responder = (r) =>
        act(async () => {
          if (r === "sin red") {
            mal(new TypeError("Failed to fetch"))
          } else {
            ok(r)
          }
          await vi.advanceTimersByTimeAsync(0)
        })
    })
  api = servidor({
    [`GET ${AVANCE}`]: () => {
      if (avance === "sin red") {
        throw new TypeError("Failed to fetch")
      }
      return avance
    },
    "GET /prospeccion-linkedin/leads": (_, q) =>
      lista?.(q) ?? { json: q.get("estado") !== "nuevo" ? [] : q.has("ciudad") ? filtrados : leads },
    "GET /config/general": () => ({ json: { linkedin_cooldown_horas: horas } }),
    "POST /prospeccion-linkedin/buscar": post,
    "POST /prospeccion-linkedin/buscar-empresa": post,
  })
})

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(document, "hidden")
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("Avance de la búsqueda de LinkedIn", () => {
  it("cuenta cada fase, trae los leads en vivo y deja el resumen, sin toast", async () => {
    await abrir()
    hay("Sin leads nuevos")
    await pulsar("Buscar ahora")
    expect(barra()?.hasAttribute("value")).toBe(false)
    hay("Empezando la búsqueda…")
    hay("Los leads irán apareciendo aquí.")
    noHay("Sin leads nuevos")
    expect(deshabilitado("Buscar ahora")).toBe(true)
    expect(deshabilitado("Buscar por empresa")).toBe(true)

    await llega(PERFILES)
    hay("Buscando “Gerente de marketing” (1 de 2)")

    leads = [lead(1)]
    await llega(revision(1))
    hay("Revisando perfiles: 1 de 25 · 1 lead guardado")
    hay("Persona 1")
    const anuncio = screen.getByText("Revisando los perfiles encontrados")

    // El de más prioridad llega primero del servidor, pero no empuja la tarjeta que ya se veía.
    leads = [lead(2, { prioridad: 40 }), lead(1)]
    await llega(revision(12))
    expect(barra()?.value).toBe(66)
    hay("Revisando perfiles: 12 de 25 · 12 leads guardados")
    expect(screen.getAllByText(/^Persona \d$/).map((n) => n.textContent)).toEqual(["Persona 1", "Persona 2"])
    expect(anuncio.textContent).toBe("Revisando los perfiles encontrados")

    const antes = lecturas()
    await pasan(3_000)
    expect(lecturas()).toBe(antes)

    avance = { json: TERMINADA }
    await responder({ json: RESPUESTA })
    expect(barra()).toBeNull()
    hay("25 leads nuevos.")
    hay(/^Próxima búsqueda disponible/)
    expect(screen.getAllByText(/^Persona \d$/).map((n) => n.textContent)).toEqual(["Persona 2", "Persona 1"])
    expect(toast.success).not.toHaveBeenCalled()

    const total = consultas()
    await pasan(30_000)
    expect(consultas()).toBe(total)
  })

  it("al entrar con una en curso de otra persona, dice de quién es y calcula la espera al terminar", async () => {
    avance = { json: { ...revision(4), iniciada_por: "Ana Pérez" } }
    await abrir()
    hay("Revisando perfiles: 4 de 25 · 4 leads guardados")
    hay(/La inició Ana Pérez\./)
    expect(deshabilitado("Buscar ahora")).toBe(true)
    await llega({ ...TERMINADA, iniciada_por: "Ana Pérez" })
    hay("25 leads nuevos.")
    hay(/^Próxima búsqueda disponible/)
    expect(deshabilitado("Buscar por empresa")).toBe(false)
  })

  it("no muestra la búsqueda anterior como resultado de la nueva", async () => {
    horas = 1
    avance = { json: ANTERIOR }
    await abrir()
    noHay("7 leads nuevos.")
    await pulsar("Buscar ahora")
    await pasan(6_000)
    expect(barra()).toBeTruthy()
    noHay("7 leads nuevos.")
    // Terminó tan rápido que nunca se la vio en curso.
    await llega(TERMINADA)
    hay("25 leads nuevos.")
  })

  it("con filtros dice cuántos de esta búsqueda se ven y los quita", async () => {
    await abrir()
    escribir("Ciudad", "Quito")
    await pasan(400)
    await pulsar("Buscar ahora")
    hay("Los leads que cumplan con tus filtros irán apareciendo aquí.")
    await llega(revision(1))
    filtrados = [lead(1), lead(2), lead(3), lead(9, { created_at: hace(900) })]
    leads = [...filtrados, lead(4)]
    avance = { json: TERMINADA }
    await responder({ json: RESPUESTA })
    hay("25 leads nuevos.")
    hay("Con tus filtros ves 3.")
    await pulsar("Quitar filtros")
    await pasan(400)
    hay("Persona 4")
    noHay(/Con tus filtros/)
    expect((screen.getByLabelText("Ciudad") as HTMLInputElement).value).toBe("")
  })

  it("sin saber cuáles son de esta búsqueda, no da un número", async () => {
    avance = { json: { ...TERMINADA, terminada_en: hace(5), iniciada_en: hace(9) } }
    filtrados = [lead(1, { created_at: undefined })]
    await abrir()
    escribir("Ciudad", "Quito")
    await pasan(400)
    hay("Tienes filtros puestos: puede que no los veas todos.")
  })

  it("si falla a la mitad, explica por qué una sola vez", async () => {
    await abrir()
    await pulsar("Buscar ahora")
    await llega(revision(3))
    const detail = "LinkedIn tardó demasiado en responder. Leads guardados: 3."
    avance = { json: { ...revision(3), estado: "fallida", mensaje: detail, terminada_en: hace(-4) } }
    await responder({ status: 502, json: { detail } })
    hay("La búsqueda no se completó.")
    hay(detail)
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("con un aviso, lo cuenta sin tratarlo como falla; el 100 % no es el final", async () => {
    avance = { json: { ...revision(25), porcentaje: 100 } }
    await abrir()
    expect(barra()?.value).toBe(100)
    const mensaje = "No se pudo leer la publicación reciente de 2 perfiles."
    await llega({ ...TERMINADA, mensaje })
    hay("25 leads nuevos.")
    hay(mensaje)
    noHay("La búsqueda no se completó.")
  })

  it("si la conexión del servidor no aguanta la espera (504), manda el avance", async () => {
    await abrir()
    await pulsar("Buscar ahora")
    avance = { json: revision(2) }
    await responder({ status: 504, json: null })
    hay("Revisando perfiles: 2 de 25 · 2 leads guardados")
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("409: lo dice y muestra la que está en curso", async () => {
    await abrir()
    await pulsar("Buscar ahora")
    avance = { json: { ...PERFILES, iniciada_por: "Ana Pérez" } }
    const detail = "Ya hay una búsqueda en curso. Espera a que termine."
    await responder({ status: 409, json: { detail } })
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(detail)
    expect(barra()).toBeTruthy()
    hay(/La inició Ana Pérez\./)
  })

  it("si se corta la conexión y el servidor sigue, no hay error", async () => {
    await abrir()
    await pulsar("Buscar ahora")
    await llega(revision(2))
    avance = "sin red"
    await responder("sin red")
    expect(barra()).toBeTruthy()
    await llega(TERMINADA)
    hay("25 leads nuevos.")
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("si nunca empezó, el error se ve", async () => {
    await abrir()
    await pulsar("Buscar ahora")
    await responder("sin red")
    expect(barra()).toBeNull()
    expect(toast.error).toHaveBeenCalledOnce()
    expect(deshabilitado("Buscar ahora")).toBe(false)
  })

  it("si el servidor se reinicia a mitad, dice que se interrumpió", async () => {
    avance = { json: revision(3) }
    await abrir()
    await llega(NADA)
    hay("La búsqueda se interrumpió por un error. Leads guardados: 3.")
  })

  it("servidor anterior (404): todo como antes y no vuelve a preguntar", async () => {
    avance = { status: 404, json: { detail: "Not Found" } }
    await abrir()
    await pulsar("Buscar ahora")
    hay("Buscando…")
    await pasan(30_000)
    expect(barra()).toBeNull()
    await responder({ json: RESPUESTA })
    expect(consultas()).toBe(1)
    expect(toast.success).toHaveBeenCalledExactlyOnceWith("Se encontraron 25 leads nuevos.")
    expect(toast.error).not.toHaveBeenCalled()
    hay("Perfiles revisados")
  })

  it("deja de preguntar al salir y con la pestaña oculta", async () => {
    avance = { json: PERFILES }
    const { unmount } = await abrir()
    await act(async () => ocultar(true))
    const oculta = consultas()
    await pasan(15_000)
    expect(consultas()).toBe(oculta)
    await act(async () => ocultar(false))
    expect(consultas()).toBe(oculta + 1)
    unmount()
    await pasan(15_000)
    expect(consultas()).toBe(oculta + 1)
  })

  it("un fallo suelto de la consulta no rompe nada", async () => {
    avance = { json: PERFILES }
    await abrir()
    avance = "sin red"
    await pasan(3_000)
    expect(barra()).toBeTruthy()
    await llega(revision(5))
    hay("Revisando perfiles: 5 de 25 · 5 leads guardados")
  })

  it("al volver se ve el resumen reciente, hasta que se cierra", async () => {
    avance = { json: { ...TERMINADA, iniciada_en: hace(14), terminada_en: hace(10) } }
    const { unmount } = await abrir()
    hay("25 leads nuevos.")
    await pulsar("Cerrar resumen")
    noHay("25 leads nuevos.")
    unmount()
    await abrir()
    noHay("25 leads nuevos.")
    hay(/^Próxima búsqueda disponible/)
  })
})

describe("Buscar por empresa", () => {
  it("cierra el diálogo y muestra la misma barra, sin «1 de 2»", async () => {
    await abrir()
    await buscarEmpresa("Acme")
    expect(screen.queryByRole("dialog")).toBeNull()
    hay("Buscando personas en “Acme”")
    await llega({ ...PERFILES, tipo: "empresa", buscando: "Acme" })
    hay("Buscando personas en “Acme”")
    noHay(/1 de 2/)
  })

  it("si no la encuentra, queda explicado y el nombre se puede corregir", async () => {
    await abrir()
    await buscarEmpresa("Acmee")
    const detail = "No se encontró 'Acmee' en LinkedIn"
    avance = {
      json: { ...PERFILES, tipo: "empresa", estado: "fallida", mensaje: detail, terminada_en: hace(-1) },
    }
    await responder({ status: 404, json: { detail } })
    hay(`${detail}.`)
    expect(toast.error).not.toHaveBeenCalled()
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Buscar por empresa" })))
    expect((screen.getByLabelText("Nombre de la empresa en LinkedIn") as HTMLInputElement).value).toBe("Acmee")
  })

  it("429 y 422 se explican como antes, sin mostrar la búsqueda anterior", async () => {
    avance = { json: { ...ANTERIOR, tipo: "empresa" } }
    await abrir()
    await buscarEmpresa("Acme")
    await responder({ status: 429, json: { detail: "Espera un momento." } })
    expect(toast.error).toHaveBeenCalledExactlyOnceWith("Espera un momento.")
    noHay("7 leads nuevos.")
    expect(barra()).toBeNull()
  })
})

/** Una respuesta que la prueba suelta cuando quiere. */
function aplazada() {
  let soltar!: (r: Respuesta) => void
  const promesa = new Promise<Respuesta>((ok) => (soltar = ok))
  return { promesa, llega: (r: Respuesta) => act(async () => void (soltar(r), await vi.advanceTimersByTimeAsync(0))) }
}

describe("Casos límite de la búsqueda", () => {
  for (const [status, que] of [
    [422, "criterios"],
    [429, "empresa"],
  ] as const) {
    for (const previa of [ANTERIOR, NADA]) {
      it(`${status}: un «buscando» pasajero no deja barra ni resumen (antes: ${previa.estado})`, async () => {
        horas = 1
        avance = { json: previa }
        await abrir()
        avance = { json: { ...PERFILES, tipo: que } }
        await (que === "empresa" ? buscarEmpresa("Acme") : pulsar("Buscar ahora"))
        expect(barra()).toBeTruthy()
        await llega(previa)
        noHay("7 leads nuevos.")
        noHay(/se interrumpió/)
        // La respuesta llega con otra lectura en camino que aún dice «buscando».
        const enCamino = aplazada()
        avance = enCamino.promesa as unknown as Respuesta
        await pasan(3_000)
        await responder({ status, json: { detail: "No se puede." } })
        await enCamino.llega({ json: PERFILES })
        avance = { json: previa }
        const total = consultas()
        await pasan(9_000)
        expect(consultas()).toBe(total)
        expect(barra()).toBeNull()
        noHay("7 leads nuevos.")
        noHay(/se interrumpió/)
        expect(toast.error).toHaveBeenCalledExactlyOnceWith("No se puede.")
        expect(deshabilitado("Buscar ahora")).toBe(false)
      })
    }
  }

  it("un 200 gana a un avance que ya no la conoce", async () => {
    await abrir()
    await pulsar("Buscar ahora")
    await llega(revision(3))
    await llega(NADA)
    await responder({ json: RESPUESTA })
    hay("25 leads nuevos.")
    noHay(/se interrumpió/)
  })

  it("un 200 tardío reemplaza a «se interrumpió»", async () => {
    await abrir()
    await pulsar("Buscar ahora")
    await llega(revision(3))
    avance = { json: NADA }
    await pasan(61_000)
    hay(/^La búsqueda se interrumpió/)
    await responder({ json: RESPUESTA })
    hay("25 leads nuevos.")
    noHay(/se interrumpió/)
  })

  it("si nunca aparece en curso, deja de esperarla; si luego responde, manda la respuesta", async () => {
    await abrir()
    await pulsar("Buscar ahora")
    await pasan(45_000)
    expect(barra()).toBeTruthy()
    await pasan(18_000)
    expect(barra()).toBeNull()
    hay("No se pudo confirmar que la búsqueda empezó.")
    expect(deshabilitado("Buscar ahora")).toBe(false)
    const total = consultas()
    await pasan(9_000)
    expect(consultas()).toBe(total)
    avance = { json: TERMINADA }
    await responder({ json: RESPUESTA })
    hay("25 leads nuevos.")
    noHay("No se pudo confirmar que la búsqueda empezó.")
  })

  it("el foco no se pierde al buscar, quitar filtros ni cerrar el resumen", async () => {
    await abrir()
    escribir("Ciudad", "Quito")
    await pasan(400)
    screen.getAllByRole("button", { name: "Buscar ahora" })[0].focus()
    await pulsar("Buscar ahora")
    enZona()
    await llega(revision(1))
    avance = { json: TERMINADA }
    await responder({ json: RESPUESTA })
    enZona()
    screen.getByRole("button", { name: "Quitar filtros" }).focus()
    await pulsar("Quitar filtros")
    await pasan(400)
    enZona()
    screen.getByRole("button", { name: "Cerrar resumen" }).focus()
    await pulsar("Cerrar resumen")
    enZona()
  })

  it("el foco no se pierde al cerrarse el diálogo de empresa", async () => {
    await abrir()
    screen.getByRole("button", { name: "Buscar por empresa" }).focus()
    await buscarEmpresa("Acme")
    await pasan(50)
    enZona()
  })

  it("el fallo tardío de una lectura vieja no vacía la lista ni avisa", async () => {
    const vieja = aplazada()
    lista = () => vieja.promesa
    avance = { json: PERFILES }
    await abrir()
    lista = null
    leads = [lead(1)]
    await llega(revision(1))
    hay("Persona 1")
    await vieja.llega({ status: 500, json: { detail: "Falló" } })
    hay("Persona 1")

    const deFiltros = aplazada()
    lista = () => deFiltros.promesa
    escribir("Ciudad", "Quito")
    await pasan(400)
    lista = null
    filtrados = [lead(2)]
    escribir("Ciudad", "Quit")
    await pasan(400)
    await deFiltros.llega({ status: 500, json: { detail: "Falló" } })
    hay("Persona 2")
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("si al terminar la mía ya corre la de otra persona, sigue esa", async () => {
    await abrir()
    await pulsar("Buscar ahora")
    await llega(revision(25))
    avance = { json: { ...PERFILES, buscando: "Director", iniciada_por: "Ana Pérez", iniciada_en: hace(-5) } }
    await responder({ json: RESPUESTA })
    hay("Buscando “Director” (1 de 2)")
    hay(/La inició Ana Pérez\./)
    expect(toast.success).toHaveBeenCalledExactlyOnceWith("Se encontraron 25 leads nuevos.")
  })

  it("la de otra persona sigue en pantalla aunque se vea antes de mi respuesta, y mis leads aparecen ya", async () => {
    await abrir()
    await pulsar("Buscar ahora")
    await llega(revision(1))
    await llega({ ...PERFILES, buscando: "Director", iniciada_por: "Ana Pérez", iniciada_en: hace(-5) })
    lista = () => ({ json: [lead(9)] })
    await responder({ json: RESPUESTA })
    hay("Buscando “Director” (1 de 2)")
    hay(/La inició Ana Pérez\./)
    hay("Persona 9")
    expect(toast.success).toHaveBeenCalledExactlyOnceWith("Se encontraron 25 leads nuevos.")
  })

  it("servidor anterior: al terminar lee con los filtros de ahora, y si falla lo dice", async () => {
    avance = { status: 404, json: { detail: "Not Found" } }
    await abrir()
    await pulsar("Buscar ahora")
    escribir("Ciudad", "Quito")
    await pasan(400)
    filtrados = [lead(8)]
    await responder({ json: RESPUESTA })
    hay("Persona 8")

    horas = 0
    cleanup()
    await abrir()
    await pulsar("Buscar ahora")
    lista = () => ({ status: 500, json: { detail: "Falló" } })
    await responder({ json: RESPUESTA })
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      "No se pudieron cargar los leads nuevos. Actualiza la pantalla.",
    )
  })

  it("mientras relee la lista con filtros no dice que no se sabe; si falla, sí", async () => {
    await abrir()
    escribir("Ciudad", "Quito")
    await pasan(400)
    await pulsar("Buscar ahora")
    await llega({ ...PERFILES })
    const lectura = aplazada()
    lista = () => lectura.promesa
    await llega(TERMINADA)
    hay("25 leads nuevos.")
    noHay(/puede que no los veas todos/)
    noHay("Ningún lead con estos filtros")
    await lectura.llega({ status: 500, json: { detail: "Falló" } })
    hay("Tienes filtros puestos: puede que no los veas todos.")
  })

  it("un resumen armado con la respuesta y cerrado no reaparece al volver", async () => {
    horas = 0
    await abrir()
    await pulsar("Buscar ahora")
    avance = "sin red"
    await responder({ json: RESPUESTA })
    hay("25 leads nuevos.")
    await pulsar("Cerrar resumen")
    cleanup()
    avance = { json: { ...TERMINADA, terminada_en: hace(1) } }
    await abrir()
    noHay("25 leads nuevos.")
    // Otra búsqueda con el mismo resultado, vista en curso, sí se cuenta.
    await pulsar("Buscar ahora")
    await llega({ ...PERFILES, iniciada_en: hace(0) })
    await llega({ ...TERMINADA, iniciada_en: hace(0), terminada_en: hace(0) })
    hay("25 leads nuevos.")
  })

  it("en una falla se anuncia también el motivo", async () => {
    avance = { json: { ...revision(3), estado: "fallida", mensaje: "LinkedIn no respondió.", terminada_en: hace(1) } }
    await abrir()
    expect(screen.getByRole("status").textContent).toBe("La búsqueda no se completó. LinkedIn no respondió.")
  })
})
