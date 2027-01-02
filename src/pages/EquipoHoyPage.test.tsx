import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { AppRoutes } from "@/App"
import { ThemeProvider } from "@/components/theme-provider"
import { miDia, tarea } from "@/test/mi-dia"
import { pulsar, servidor, SUPERVISOR, VENDEDOR } from "@/test/mover"
import { useAuthStore } from "@/store/auth-store"
import type { EmbudoConversion, EtapaConversion } from "@/types/embudo"
import type { Decision, EquipoHoy, VendedorHoy } from "@/types/equipo-hoy"
import type { Perfil } from "@/types/perfil"

vi.mock("@/pages/HomePage", () => ({ HomePage: () => <p>pagina inicio</p> }))
vi.mock("@/lib/perfil-api", () => ({
  fetchPerfil: vi.fn(),
  listPerfiles: async () => [{ id: "v1", nombre_completo: "Ana Ruiz", equipo: "ventas", activo: true }],
}))

const persona = (extra: Partial<VendedorHoy> = {}): VendedorHoy => ({
  perfil_id: "v1", nombre: "Ana Ruiz", tocaban: 6, hechas: 2, anoto_hoy: true, atrasadas: 0, clientes_nuevos: 0, ...extra,
})
const COTIZACION: Decision = {
  tipo: "cotizacion", id: "q1", cotizacion_id: "q1", cliente: "Hotel Brisa", pedido_por: "Ana Ruiz", total: "$4.100,00",
  motivos: ["Tiene un precio más bajo de lo permitido."],
}
const DOCUMENTO: Decision = {
  tipo: "documento", id: "d1", cotizacion_id: "q2", cliente: "Café Modelo", pedido_por: null, total: null, motivos: [],
}
const equipo = (extra: Partial<EquipoHoy> = {}): EquipoHoy => ({
  fecha: "2027-01-04", vendedores: [persona()], decisiones: [], ...extra,
})
const paso = (codigo: string, nombre: string, base: number, avanzaron: number, esperada: number | null = null) =>
  ({
    codigo, nombre, tono: "temprana", llegaron: base, base, avanzaron, abiertas: 0, perdidas: base - avanzaron,
    conversion_pct: base ? (100 * avanzaron) / base : null, conversion_esperada_pct: esperada,
  }) as EtapaConversion
const embudo = (extra: Partial<EmbudoConversion> = {}) =>
  ({
    total: 30,
    etapas: [paso("a", "Interesado", 30, 18), paso("b", "Contactado", 18, 4, 40), paso("c", "Propuesta", 4, 3)],
    mas_debil: { codigo: "b", motivo: "bajo_lo_esperado" },
    estado_debil: "senalada",
    ...extra,
  }) as EmbudoConversion

type Rutas = Parameters<typeof servidor>[0]
async function montar(rutas: Rutas = {}, ruta = "/equipo-hoy", perfil: Perfil = SUPERVISOR) {
  const api = servidor({
    "GET /equipo-hoy": () => ({ json: equipo() }),
    "GET /embudo/conversion": () => ({ json: embudo() }),
    "GET /config/general": () => ({ json: {} }),
    ...rutas,
  })
  useAuthStore.setState({ session: { user: { id: perfil.id } } as never, user: { id: perfil.id } as never, perfil, loading: false })
  render(
    <ThemeProvider defaultTheme="light" storageKey="test-theme">
      <MemoryRouter initialEntries={[ruta]}><AppRoutes /></MemoryRouter>
    </ThemeProvider>,
  )
  await act(async () => {})
  return api
}
const bloque = async (name: string) => within(await screen.findByRole("region", { name }))
const fallo = () => ({ status: 500, json: { detail: "Error interno del servidor" } })

beforeEach(() => vi.useFakeTimers({ now: new Date("2027-01-04T14:30:00Z"), toFake: ["Date"] }))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe("cada persona", () => {
  it.each<[string, Partial<VendedorHoy>, string, string]>([
    ["terminó", { hechas: 6 }, "Al día", "Hizo 6 de las 6 que le tocaban"],
    ["va a medias", { hechas: 2 }, "Le faltan 4", "Hizo 2 de las 6 que le tocaban"],
    ["le falta una", { hechas: 5 }, "Le falta 1", "Hizo 5 de las 6 que le tocaban"],
    ["no empezó", { hechas: 0, anoto_hoy: false }, "No ha anotado nada hoy", "Hizo 0 de las 6 que le tocaban"],
  ])("%s", async (_, extra, estado, texto) => {
    await montar({ "GET /equipo-hoy": () => ({ json: equipo({ vendedores: [persona(extra)] }) }) })
    const equipoHoy = await bloque("Cómo va cada persona")
    expect(equipoHoy.getByText(estado)).toBeTruthy()
    expect(equipoHoy.getByText(texto)).toBeTruthy()
    // Nadie sale en rojo.
    expect(document.querySelector('[data-variant="destructive"]')).toBeNull()
  })

  it.each<[string, Partial<VendedorHoy>, string[]]>([
    ["no tenía nada agendado", { tocaban: 0, hechas: 0, anoto_hoy: false }, ["No tenía nada agendado para hoy."]],
    ["solo tiene de antes", { tocaban: 0, hechas: 0, antiguas: 12 }, ["No tenía nada agendado para hoy.", "12 de antes"]],
    ["hizo todo y tiene de antes", { hechas: 6, atrasadas: 1, antiguas: 1 }, ["1 atrasada · 1 de antes"]],
  ])("no dice «Al día» si %s", async (_, extra, textos) => {
    await montar({ "GET /equipo-hoy": () => ({ json: equipo({ vendedores: [persona(extra)] }) }) })
    const equipoHoy = await bloque("Cómo va cada persona")
    for (const texto of textos) {
      expect(equipoHoy.getByText(texto)).toBeTruthy()
    }
    expect(equipoHoy.queryByText("Al día")).toBeNull()
  })

  it("dice lo que puede necesitar ayuda, en el orden del servidor", async () => {
    const vendedores = [
      persona({ perfil_id: "v2", nombre: "Zoe Paz", atrasadas: 2, clientes_nuevos: 1 }),
      persona({ atrasadas: 1, clientes_nuevos: 3 }),
    ]
    await montar({ "GET /equipo-hoy": () => ({ json: equipo({ vendedores }) }) })
    const filas = (await bloque("Cómo va cada persona")).getAllByRole("listitem")
    expect(filas[0].textContent).toContain("Zoe Paz")
    expect(filas[0].textContent).toContain("2 atrasadas · 1 cliente nuevo esperando")
    expect(filas[1].textContent).toContain("1 atrasada · 3 clientes nuevos esperando")
    expect(screen.getByText(/Van 4 de las 12 tareas que le tocaban hoy al equipo/)).toBeTruthy()
  })

  it("lo propio se abre en «Mi día»", async () => {
    await montar({ "GET /equipo-hoy": () => ({ json: equipo({ vendedores: [persona({ perfil_id: "p1" })] }) }) })
    expect((await screen.findByRole("link", { name: /^Ver tu día/ })).getAttribute("href")).toBe("/")
  })

  it("sin nadie, dice para qué sirve", async () => {
    await montar({ "GET /equipo-hoy": () => ({ json: equipo({ vendedores: [] }) }) })
    expect(await screen.findByText("Todavía no hay nadie vendiendo")).toBeTruthy()
  })
})

describe("quién entra", () => {
  it("un vendedor vuelve al inicio y no se pide nada", async () => {
    const api = await montar({}, "/equipo-hoy", VENDEDOR)
    expect(await screen.findByText("pagina inicio")).toBeTruthy()
    expect(api.de("GET", "/equipo-hoy")).toHaveLength(0)
  })

  it("tampoco al día de otra persona", async () => {
    const api = await montar({}, "/equipo-hoy/v1", VENDEDOR)
    expect(await screen.findByText("pagina inicio")).toBeTruthy()
    expect(api.de("GET", "/mi-dia")).toHaveLength(0)
  })
})

describe("el día de una persona", () => {
  const rutas: Rutas = {
    "GET /mi-dia": () => ({
      json: miDia({ perfil_id: "v1", nombre: "Ana Ruiz", propio: false, ahora: tarea(1), despues: [tarea(2)] }),
    }),
  }

  it("se abre desde la lista, dice de quién es, sin botones para registrar y con regreso", async () => {
    await montar(rutas)
    fireEvent.click(await screen.findByRole("link", { name: "Ver su día: Ana Ruiz" }))
    expect(await screen.findByText(/^Estás viendo el día de Ana Ruiz\./)).toBeTruthy()
    const main = within(screen.getByRole("main"))
    await main.findByText("Llama a Persona 1")
    expect(main.queryAllByRole("button")).toHaveLength(0)
    fireEvent.click(main.getByRole("link", { name: "Volver a Equipo hoy" }))
    expect(await screen.findByRole("heading", { level: 1, name: "Tu equipo hoy" })).toBeTruthy()
  })

  it("desde un enlace también sabe el nombre", async () => {
    await montar(rutas, "/equipo-hoy/v1")
    expect(await screen.findByText(/^Estás viendo el día de Ana Ruiz\./)).toBeTruthy()
  })

  it.each([
    ["una dirección que no es de nadie", "no-es-un-id", 422, "Input should be a valid UUID"],
    ["alguien que no está", "v9", 404, "Perfil no encontrado."],
  ])("con %s lo dice, sin nada que reintentar y con regreso", async (_, id, status, detail) => {
    await montar({ "GET /mi-dia": () => ({ status, json: { detail } }) }, `/equipo-hoy/${id}`)
    const main = within(screen.getByRole("main"))
    expect(await main.findByRole("heading", { name: "No encontramos a esa persona." })).toBeTruthy()
    expect(main.queryByText(/Estás viendo el día|No pudimos cargar|UUID/)).toBeNull()
    expect(main.queryByRole("button", { name: "Intentar de nuevo" })).toBeNull()
    fireEvent.click(main.getByRole("link", { name: "Volver a Equipo hoy" }))
    expect(await screen.findByRole("heading", { level: 1, name: "Tu equipo hoy" })).toBeTruthy()
  })

  it("si solo falló la lectura, se puede repetir", async () => {
    await montar({ "GET /mi-dia": fallo }, "/equipo-hoy/v1")
    expect(await screen.findByText("No pudimos cargar su día")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Intentar de nuevo" })).toBeTruthy()
  })

  it("el propio lleva a «Mi día»", async () => {
    await montar(rutas, "/equipo-hoy/p1")
    expect(await screen.findByText("pagina inicio")).toBeTruthy()
  })
})

describe("lo que espera una decisión", () => {
  it("abre la cotización o el documento exactos, y nunca se aprueba desde la lista", async () => {
    await montar({
      "GET /equipo-hoy": () => ({ json: equipo({ decisiones: [COTIZACION, DOCUMENTO] }) }),
      "GET /cotizaciones/q2": () => ({ status: 404, json: { detail: "No existe" } }),
    })
    const decisiones = await bloque("Necesita tu decisión")
    const enlaces = decisiones.getAllByRole("link", { name: /^Ver y decidir/ })
    expect(enlaces.map((e) => e.getAttribute("href"))).toEqual(["/cotizaciones/q1", "/cotizaciones/q2?documento=d1"])
    expect(decisiones.getByText("Cotización para Hotel Brisa")).toBeTruthy()
    expect(
      decisiones.getByText("La pide Ana Ruiz. Total para el cliente: $4.100,00. Tiene un precio más bajo de lo permitido."),
    ).toBeTruthy()
    expect(decisiones.getByText("Documento de alcance para Café Modelo")).toBeTruthy()
    expect(decisiones.queryByRole("button")).toBeNull()
    expect(screen.getByRole("button", { name: "2 esperan tu decisión" })).toBeTruthy()
    fireEvent.click(enlaces[1])
    fireEvent.click(await screen.findByRole("link", { name: "Volver a Equipo hoy" }))
    expect(await screen.findByRole("heading", { level: 1, name: "Tu equipo hoy" })).toBeTruthy()
  })

  it("vacía dice que no hay nada", async () => {
    await montar()
    expect(await screen.findByText("No hay nada esperando tu decisión.")).toBeTruthy()
  })

  it("si no se pudo leer lo dice, y al volver a intentar aparece", async () => {
    let i = 0
    await montar({ "GET /equipo-hoy": () => ({ json: equipo({ decisiones: i++ ? [COTIZACION] : null }) }) })
    const decisiones = await bloque("Necesita tu decisión")
    expect(decisiones.getByText("No pudimos cargar lo que espera tu decisión.")).toBeTruthy()
    expect(screen.queryByText("No hay nada esperando tu decisión.")).toBeNull()
    expect(screen.getByText("Ana Ruiz")).toBeTruthy()
    await pulsar("Intentar de nuevo")
    expect(await screen.findByText("Cotización para Hotel Brisa")).toBeTruthy()
  })
})

describe("dónde se caen las ventas", () => {
  it("dice la etapa y cuántas pasaron, de los últimos 90 días", async () => {
    let busqueda = ""
    await montar({ "GET /embudo/conversion": (_, q) => ((busqueda = String(q)), { json: embudo() }) })
    const caen = await bloque("Dónde se caen las ventas")
    expect(await caen.findByText("La mayoría se queda en Contactado.")).toBeTruthy()
    expect(caen.getByText("De 18 que llegaron, 4 pasaron a Propuesta. Esperabas 7.")).toBeTruthy()
    expect(busqueda).toBe("desde=2026-10-07&hasta=2027-01-04")
  })

  it.each<[string, Partial<EmbudoConversion>, string]>([
    ["pocos datos", { mas_debil: null, estado_debil: "pocos_datos" }, "Aún hay pocas ventas para saberlo."],
    [
      // El servidor solo miró las que tienen conversión esperada: de las demás no se sabe.
      "alguna esperada y todas bien",
      { mas_debil: null, estado_debil: "segun_lo_esperado" },
      "Las etapas que se pueden comparar van como esperabas.",
    ],
    [
      "ninguna esperada y todas bien",
      { etapas: [paso("a", "Interesado", 20, 20)], mas_debil: null, estado_debil: "segun_lo_esperado" },
      "Ninguna etapa se queda atrás.",
    ],
    [
      "alguna sin comparar y las demás bien",
      { etapas: [paso("a", "Interesado", 20, 20), paso("b", "Contactado", 4, 1)], mas_debil: null, estado_debil: "segun_lo_esperado" },
      "De las etapas que se pueden comparar, ninguna se queda atrás.",
    ],
    [
      "todas con esperada y todas bien",
      { etapas: [paso("a", "Interesado", 20, 19, 90)], mas_debil: null, estado_debil: "segun_lo_esperado" },
      "Todas las etapas van como esperabas.",
    ],
    [
      "etapas sin comparar",
      {
        etapas: [paso("a", "Interesado", 20, 14, 90), paso("b", "Contactado", 14, 2)],
        mas_debil: { codigo: "a", motivo: "bajo_lo_esperado" },
      },
      "De las etapas con datos suficientes, Interesado es la que más se aleja de lo que esperabas.",
    ],
    [
      "etapas con pocas ventas",
      {
        etapas: [paso("a", "Interesado", 20, 14), paso("b", "Contactado", 9, 1)],
        mas_debil: { codigo: "a", motivo: "menor_conversion" },
      },
      "De las etapas con datos suficientes, Interesado es de la que menos avanzan.",
    ],
    [
      // Pasa más de la mitad: «la mayoría se queda» sería falso.
      "pasan casi todas",
      { etapas: [paso("a", "Interesado", 20, 14, 90), paso("b", "Contactado", 14, 14, 50)], mas_debil: { codigo: "a", motivo: "bajo_lo_esperado" } },
      "Interesado es la etapa que más se aleja de lo que esperabas.",
    ],
    [
      "la última etapa",
      { etapas: [paso("a", "Propuesta", 20, 4)], mas_debil: { codigo: "a", motivo: "menor_conversion" } },
      "De 20 que llegaron, 4 se ganaron.",
    ],
  ])("con %s", async (_, extra, texto) => {
    await montar({ "GET /embudo/conversion": () => ({ json: embudo(extra) }) })
    expect(await screen.findByText(texto)).toBeTruthy()
  })
})

describe("cada bloque falla por su cuenta", () => {
  it("sin el embudo, el equipo sigue; se puede volver a intentar", async () => {
    let i = 0
    await montar({ "GET /embudo/conversion": () => (i++ ? { json: embudo() } : fallo()) })
    const caen = await bloque("Dónde se caen las ventas")
    expect(await caen.findByText("No pudimos cargar dónde se caen las ventas.")).toBeTruthy()
    expect(screen.getByText("Ana Ruiz")).toBeTruthy()
    await pulsar("Intentar de nuevo")
    expect(await screen.findByText("La mayoría se queda en Contactado.")).toBeTruthy()
  })

  it("sin el equipo, el embudo sigue y no se dice que no hay nada pendiente", async () => {
    await montar({ "GET /equipo-hoy": fallo })
    expect(await screen.findByText("No pudimos cargar tu equipo ni lo que espera tu decisión.")).toBeTruthy()
    expect(await screen.findByText("La mayoría se queda en Contactado.")).toBeTruthy()
    expect(screen.queryByText("No hay nada esperando tu decisión.")).toBeNull()
  })
})

it("al volver a la pestaña se pone al día; si no puede, lo dice y deja lo que había", async () => {
  let i = 0
  await montar({
    "GET /equipo-hoy": () => [{ json: equipo() }, { json: equipo({ vendedores: [persona({ hechas: 6 })] }) }, fallo()][Math.min(i++, 2)],
  })
  await screen.findByText("Le faltan 4")
  const volver = () => act(async () => void document.dispatchEvent(new Event("visibilitychange")))
  await volver()
  expect(await screen.findByText("Al día")).toBeTruthy()
  await volver()
  await waitFor(() => expect(screen.getByText("No pudimos actualizar. Esto es lo último que cargó.")).toBeTruthy())
  expect(screen.getByText("Al día")).toBeTruthy()
})
