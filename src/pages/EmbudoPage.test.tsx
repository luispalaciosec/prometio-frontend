import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { useLayoutEffect } from "react"
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { AppRoutes } from "@/App"
import { ThemeProvider } from "@/components/theme-provider"
import { ApiError } from "@/lib/api-client"
import { EmbudoPage } from "@/pages/EmbudoPage"
import { useAuthStore } from "@/store/auth-store"
import { PRUEBA_PERU, sinRegional, usarRegional } from "@/test/regional"
import type { EmbudoConversion, EmbudoSemana, EtapaConversion } from "@/types/embudo"
import type { Perfil } from "@/types/perfil"

const apiFetch = vi.hoisted(() => vi.fn())

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiFetch,
}))
vi.mock("@/pages/HomePage", () => ({ HomePage: () => <p>pagina inicio</p> }))

const SEMANA: EmbudoSemana = {
  desde: "2026-12-14",
  hasta: "2026-12-20",
  en_curso: true,
  etapas: [
    { codigo: "a", nombre: "Primera", tono: "temprana", entradas: 9, entradas_anterior: 12, meta_semanal: 10 },
    { codigo: "b", nombre: "Segunda", tono: "media", entradas: 4, entradas_anterior: 4, meta_semanal: null },
    { codigo: "c", nombre: "Tercera", tono: "media", entradas: 3, entradas_anterior: 1, meta_semanal: 3 },
  ],
  ganadas: { cantidad: 2, valor: 1500, cantidad_anterior: 5, valor_anterior: 700, meta_semanal: 4 },
  perdidas: {
    cantidad: 3,
    cantidad_anterior: 1,
    causas: [
      { nombre: "Precio", cantidad: 2 },
      { nombre: "Sin motivo", cantidad: 1 },
    ],
  },
  alertas_por_vendedor: [
    { perfil_id: "p2", nombre: "Beto", alertas: 3, escaladas: 1 },
    { perfil_id: null, nombre: "Sin responsable", alertas: 1, escaladas: 0 },
  ],
  ingreso_recurrente: { mes: "2026-12-01", valor: 450, contratos: 3 },
}

const PASADA: EmbudoSemana = {
  ...SEMANA,
  desde: "2026-12-07",
  hasta: "2026-12-13",
  en_curso: false,
  alertas_por_vendedor: null,
}

const SIN_MOVIMIENTO: EmbudoSemana = {
  ...SEMANA,
  etapas: SEMANA.etapas.map((e) => ({ ...e, entradas: 0, entradas_anterior: 0, meta_semanal: null })),
  ganadas: { cantidad: 0, valor: 0, cantidad_anterior: 0, valor_anterior: 0, meta_semanal: null },
  perdidas: { cantidad: 0, cantidad_anterior: 0, causas: [] },
  alertas_por_vendedor: [],
  ingreso_recurrente: null,
}

const etapa = (codigo: string, nombre: string, x: Partial<EtapaConversion> = {}): EtapaConversion => ({
  codigo, nombre, tono: "temprana", llegaron: 21, base: 21, avanzaron: 10, abiertas: 2, perdidas: 9,
  conversion_pct: 47.6, conversion_esperada_pct: null, desde: null, dias_mediana: 2, dias_promedio: 2.2, estancias: 19, ...x,
})

const CONVERSION: EmbudoConversion = {
  desde: "2026-09-18",
  hasta: "2026-12-16",
  historial_desde: "2026-12-08",
  etapas: [
    etapa("a", "Primera", { conversion_esperada_pct: 60 }),
    // 03:00 UTC del 13 todavía es el 12 en Ecuador.
    etapa("b", "Segunda", { llegaron: 10, base: 6, avanzaron: 6, abiertas: 0, perdidas: 0, conversion_pct: 100, desde: "2026-12-13T03:00:00+00:00" }),
    etapa("c", "Tercera", { llegaron: 0, base: 0, avanzaron: 0, abiertas: 0, perdidas: 0, conversion_pct: null, dias_mediana: null, dias_promedio: null, estancias: 0 }),
  ],
  perdidas_desde: [
    { codigo: "a", nombre: "Primera", cantidad: 9, causas: [{ nombre: "Sin motivo", cantidad: 6 }, { nombre: "Precio", cantidad: 3 }] },
    { codigo: null, nombre: "Sin etapa conocida", cantidad: 1, causas: [{ nombre: "Precio", cantidad: 1 }] },
  ],
  nacidas_ganadas: { cantidad: 1, valor: 300 },
  sin_historial_completo: 4,
  total: 21,
  mas_debil: { codigo: "a", motivo: "bajo_lo_esperado" },
  estado_debil: "senalada",
}

let semana: EmbudoSemana
let conversion: EmbudoConversion
let ubicacion = ""
let navegar: ReturnType<typeof useNavigate>

function Testigo() {
  const { pathname, search } = useLocation()
  const ir = useNavigate()
  useLayoutEffect(() => {
    navegar = ir
    ubicacion = pathname + search
  })
  return null
}

const perfil = (x: Partial<Perfil> = {}) =>
  ({ id: "p1", equipo: "administrativo", nombre_completo: "Ana", email: "a@x.com", rol_ventas: null, ...x }) as Perfil
const VENDEDOR = perfil({ equipo: "ventas", rol_ventas: "vendedor" })
const SUPERVISOR = perfil({ equipo: "ventas", rol_ventas: "supervisor" })

function montar(ruta = "/embudo", quien = perfil()) {
  useAuthStore.setState({ perfil: quien })
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <EmbudoPage />
      <Testigo />
    </MemoryRouter>,
  )
}

const pedidos = () => apiFetch.mock.calls.map(([p]) => String(p)).filter((p) => p.startsWith("/embudo"))
const fila = (nombre: string) => screen.getByRole("rowheader", { name: new RegExp(nombre) }).closest("tr")!
const pulsar = (nombre: string | RegExp) => fireEvent.click(screen.getByRole("button", { name: nombre }))
const cargada = () => screen.findByRole("table")
/** El texto de una sección, por su título. */
const seccion = (titulo: string) => screen.getByRole("heading", { name: titulo }).closest("section")!
const irA = (pestana: string) => fireEvent.keyDown(screen.getByRole("tab", { name: pestana }), { key: "Enter" })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] })
  // 03:00 UTC del 17: en Ecuador todavía es el 16.
  vi.setSystemTime(new Date("2026-12-17T03:00:00Z"))
  sinRegional()
  semana = SEMANA
  conversion = CONVERSION
  apiFetch.mockReset()
  apiFetch.mockImplementation((path: string) =>
    Promise.resolve(path.startsWith("/embudo/semana") ? semana : path.startsWith("/embudo/conversion") ? conversion : []),
  )
})
afterEach(() => vi.useRealTimers())

describe("Embudo: la semana", () => {
  it("es la primera vista y pide la semana en curso sin decidir cuál es", async () => {
    montar()
    await cargada()
    expect(pedidos()).toEqual(["/embudo/semana"])
    expect(screen.getByRole("heading", { name: /14–20 de diciembre de 2026/ })).toBeTruthy()
    expect(screen.getByText("Semana en curso")).toBeTruthy()
    expect(screen.getByText(/aún no termina.*la anterior está completa/i)).toBeTruthy()
  })

  it("dice las ventas ganadas, su valor, lo que falta para la meta y la semana anterior", async () => {
    montar()
    await cargada()
    const ganadas = seccion("Ventas de la semana").textContent
    expect(ganadas).toContain("$1.500,00")
    expect(ganadas).toContain("Faltan 2 para la meta de 4")
    expect(ganadas).toContain("3 menos que la semana anterior (5 por $700,00)")
  })

  it("dice el ingreso recurrente nuevo con su mes", async () => {
    montar()
    await cargada()
    expect(screen.getByText("Ingreso recurrente nuevo")).toBeTruthy()
    expect(screen.getByText("$450,00")).toBeTruthy()
    expect(screen.getByText(/3 contratos nuevos en diciembre de 2026/)).toBeTruthy()
  })

  it("sin ingreso recurrente no aparece", async () => {
    semana = { ...SEMANA, ingreso_recurrente: null }
    montar()
    await cargada()
    expect(screen.queryByText("Ingreso recurrente nuevo")).toBeNull()
  })

  it("en cada etapa: cuántas entraron, la diferencia con palabras y la meta", async () => {
    montar()
    await cargada()
    expect(fila("Primera").textContent).toContain("9")
    expect(fila("Primera").textContent).toContain("3 menos (entraron 12)")
    expect(fila("Primera").textContent).toContain("Falta 1 para la meta de 10")
    expect(fila("Segunda").textContent).toContain("Igual (entraron 4)")
    expect(fila("Segunda").textContent).toContain("Sin meta")
    expect(fila("Tercera").textContent).toContain("2 más (entró 1)")
    expect(fila("Tercera").textContent).toContain("Meta de 3 cumplida")
  })

  it("en una semana terminada lo que faltó va en pasado, sin aviso ni alertas", async () => {
    semana = PASADA
    montar("/embudo?dia=2026-12-09")
    await cargada()
    expect(pedidos()).toEqual(["/embudo/semana?dia=2026-12-09"])
    expect(fila("Primera").textContent).toContain("Faltó 1 para la meta de 10")
    expect(screen.queryByText("Semana en curso")).toBeNull()
    expect(screen.queryByText(/aún no termina/)).toBeNull()
    expect(screen.queryByText(/Alertas/)).toBeNull()
  })

  describe("según desde cuándo hay historial", () => {
    const entradas = () => seccion("Oportunidades que entraron a cada etapa")

    it("una semana entera anterior: sin entradas ni ceros, con las ganadas y las perdidas", async () => {
      semana = { ...PASADA, historial_desde: "2026-12-14", etapas: SIN_MOVIMIENTO.etapas }
      montar("/embudo?dia=2026-12-09")
      expect(await screen.findByText("Sin datos: hay historial desde el 14 dic 2026.")).toBeTruthy()
      expect(screen.queryByRole("table")).toBeNull()
      expect(seccion("Ventas de la semana").textContent).toContain("Faltaron 2 para la meta de 4")
      expect(seccion("Por qué se perdieron").textContent).toContain("Se perdieron 3")
    })

    it("sin ganadas ni perdidas tampoco dice que no hubo movimiento", async () => {
      semana = { ...SIN_MOVIMIENTO, en_curso: false, desde: "2026-12-07", hasta: "2026-12-13", historial_desde: "2026-12-14" }
      montar("/embudo?dia=2026-12-09")
      expect(await screen.findByText(/Sin datos: hay historial/)).toBeTruthy()
      expect(screen.queryByText(/movimiento/)).toBeNull()
    })

    it.each(["2026-12-15", "2026-12-20"])("si empezó durante la semana (%s): avisa y no compara", async (historial_desde) => {
      semana = { ...SEMANA, historial_desde }
      montar()
      await cargada()
      expect(entradas().textContent).toMatch(/Están incompletas: hay historial desde el (15|20) dic 2026/)
      expect(fila("Primera").textContent).toContain("9")
      expect(entradas().textContent).not.toMatch(/meta|Meta|semana anterior|menos/)
      expect(screen.queryByText(/la anterior está completa/)).toBeNull()
    })

    it.each(["2026-12-08", "2026-12-14"])("si la que falta es la anterior (%s): meta sí, diferencia no", async (historial_desde) => {
      semana = { ...SEMANA, historial_desde }
      montar()
      await cargada()
      expect(fila("Primera").textContent).toContain("Falta 1 para la meta de 10")
      expect(entradas().textContent).not.toMatch(/Frente a|menos|incompletas/)
    })

    it("con las dos completas compara como siempre", async () => {
      semana = { ...SEMANA, historial_desde: "2026-12-07" }
      montar()
      await cargada()
      expect(fila("Primera").textContent).toContain("3 menos (entraron 12)")
    })

    it("null: todavía no hay movimientos registrados", async () => {
      semana = { ...SIN_MOVIMIENTO, historial_desde: null }
      montar()
      expect(await screen.findByText("Todavía no hay movimientos registrados.")).toBeTruthy()
      expect(screen.queryByRole("table")).toBeNull()
      expect(screen.queryByText("Aún no hay movimiento")).toBeNull()
    })
  })

  it("si solo Ganado tiene meta, no pregunta si quieres comparar con una", async () => {
    semana = { ...SEMANA, etapas: SEMANA.etapas.map((e) => ({ ...e, meta_semanal: null })) }
    montar()
    await cargada()
    expect(screen.queryByText(/¿Quieres comparar/)).toBeNull()
  })

  it("sin ninguna meta no hay columna; solo quien puede entrar a la configuración ve el enlace", async () => {
    semana = { ...SEMANA, etapas: SEMANA.etapas.map((e) => ({ ...e, meta_semanal: null })), ganadas: { ...SEMANA.ganadas, meta_semanal: null } }
    montar()
    await cargada()
    expect(screen.queryByRole("columnheader", { name: "Meta" })).toBeNull()
    expect(screen.queryByText(/meta de|Sin meta/)).toBeNull()
    expect(screen.getByRole("link", { name: /Tu proceso de venta/ }).getAttribute("href")).toBe("/configuracion/etapas")
  })

  it.each([["vendedor", VENDEDOR], ["supervisor", SUPERVISOR]])("un %s no ve el enlace a la configuración", async (_rol, quien) => {
    semana = { ...SEMANA, etapas: SEMANA.etapas.map((e) => ({ ...e, meta_semanal: null })) }
    montar("/embudo", quien)
    await cargada()
    expect(screen.queryByRole("link", { name: /Tu proceso de venta/ })).toBeNull()
  })

  it("a un vendedor no le dice que le falta la meta de todo el equipo", async () => {
    montar("/embudo", VENDEDOR)
    await cargada()
    expect(screen.getByText(/Solo tus oportunidades/)).toBeTruthy()
    expect(fila("Primera").textContent).toContain("Meta de todo el equipo: 10")
    expect(document.body.textContent).not.toMatch(/Faltan? \d/)
    expect(screen.getByRole("heading", { name: "Tus alertas de hoy" })).toBeTruthy()
  })

  it("dice los motivos de pérdida y cuántas se perdieron", async () => {
    montar()
    await cargada()
    const texto = seccion("Por qué se perdieron").textContent
    expect(texto).toContain("Se perdieron 3: 2 más que la semana anterior (1)")
    expect(texto).toMatch(/Precio.*2.*Sin motivo.*1/)
  })

  it("sin pérdidas lo dice", async () => {
    semana = { ...SEMANA, perdidas: { cantidad: 0, cantidad_anterior: 0, causas: [] } }
    montar()
    await cargada()
    expect(seccion("Por qué se perdieron").textContent).toContain("No se perdió ninguna oportunidad")
  })

  it("alertas por vendedor, con enlace a Alertas", async () => {
    montar()
    await cargada()
    const alertas = seccion("Alertas de hoy por vendedor")
    expect(alertas.textContent).toMatch(/Beto.*3 alertas.*1 escalada/)
    expect(alertas.textContent).toMatch(/Sin responsable.*1 alerta/)
    expect(within(alertas).getByRole("link", { name: "Ver alertas" }).getAttribute("href")).toBe("/alertas")
  })

  it.each([
    [[], "Nadie tiene alertas ahora"],
    [null, "No se pudieron calcular las alertas"],
  ])("alertas %j: %s", async (valor, texto) => {
    semana = { ...SEMANA, alertas_por_vendedor: valor }
    montar()
    await cargada()
    expect(seccion("Alertas de hoy por vendedor").textContent).toContain(texto)
  })

  it("anterior y siguiente piden un día de esa semana, viven en la dirección y no pasan de la actual", async () => {
    montar()
    await cargada()
    const siguiente = () => screen.getByRole("button", { name: "Semana siguiente" })
    expect(siguiente().getAttribute("aria-disabled")).toBe("true")
    fireEvent.click(siguiente())
    expect(ubicacion).toBe("/embudo")

    semana = PASADA
    pulsar("Semana anterior")
    await screen.findByRole("heading", { name: /7–13 de diciembre/ })
    expect(ubicacion).toBe("/embudo?dia=2026-12-07")
    expect(pedidos().at(-1)).toBe("/embudo/semana?dia=2026-12-07")
    expect(siguiente().getAttribute("aria-disabled")).toBe("false")

    semana = SEMANA
    fireEvent.click(siguiente())
    await screen.findByRole("heading", { name: /14–20 de diciembre/ })
    expect(pedidos().at(-1)).toBe("/embudo/semana?dia=2026-12-14")

    act(() => navegar(-1))
    expect(ubicacion).toBe("/embudo?dia=2026-12-07")
  })

  it("desde una semana pasada se vuelve a la actual de una vez", async () => {
    semana = PASADA
    montar("/embudo?dia=2026-10-07")
    await cargada()
    pulsar("Ir a la semana en curso")
    expect(ubicacion).toBe("/embudo")
  })

  it("con un día de la semana actual en la dirección, «Ir a la semana en curso» no sale ni mientras carga", async () => {
    montar("/embudo?dia=2026-12-14")
    expect(screen.queryByRole("button", { name: "Ir a la semana en curso" })).toBeNull()
    await cargada()
    expect(screen.queryByRole("button", { name: "Ir a la semana en curso" })).toBeNull()
  })

  it("con una semana pasada, sale desde que empieza a cargar", async () => {
    semana = PASADA
    montar("/embudo?dia=2026-12-13")
    expect(screen.getByRole("button", { name: "Ir a la semana en curso" })).toBeTruthy()
    await cargada()
  })

  it("una respuesta vieja que llega tarde se descarta", async () => {
    const pendientes: ((v: EmbudoSemana) => void)[] = []
    apiFetch.mockImplementation(() => new Promise((ok) => pendientes.push(ok)))
    montar("/embudo?dia=2026-12-09")
    pulsar("Semana anterior")
    await waitFor(() => expect(pendientes).toHaveLength(2))
    await act(async () => pendientes[1]({ ...PASADA, desde: "2026-11-30", hasta: "2026-12-06" }))
    await act(async () => pendientes[0](PASADA))
    expect(screen.getByRole("heading", { name: /30 de noviembre\s–\s6 de diciembre/ })).toBeTruthy()
  })

  it("mientras carga lo dice y no muestra cifras", () => {
    apiFetch.mockImplementation(() => new Promise(() => {}))
    montar()
    expect(screen.getByRole("status").textContent).toContain("Cargando")
    expect(screen.queryByRole("table")).toBeNull()
  })

  it("si falla lo explica y se puede reintentar", async () => {
    apiFetch.mockRejectedValueOnce(new ApiError(503, "No se pudo leer la configuración de la empresa."))
    montar()
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo leer la configuración")
    pulsar("Reintentar")
    expect(await cargada()).toBeTruthy()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("una semana futura en la dirección muestra el texto del servidor, sin reintentar, y deja volver", async () => {
    apiFetch.mockRejectedValueOnce(new ApiError(422, "Elige una semana que ya haya empezado."))
    montar("/embudo?dia=2027-02-01")
    expect((await screen.findByRole("alert")).textContent).toContain("ya haya empezado")
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull()
    pulsar("Ir a la semana en curso")
    expect(await cargada()).toBeTruthy()
  })

  it.each(["hola", "2026-02-31", "1500-01-01"])("un día inválido en la dirección (%s) se ignora", async (dia) => {
    montar(`/embudo?dia=${dia}`)
    await cargada()
    expect(pedidos()).toEqual(["/embudo/semana"])
  })

  it("sin movimiento ni metas enseña qué va a salir, no una tabla en ceros", async () => {
    semana = SIN_MOVIMIENTO
    montar()
    expect(await screen.findByText("Aún no hay movimiento")).toBeTruthy()
    expect(screen.queryByRole("table")).toBeNull()
    expect(screen.queryByText(/0%/)).toBeNull()
  })

  it("sin movimiento pero con metas muestra lo que falta", async () => {
    semana = { ...SIN_MOVIMIENTO, etapas: SIN_MOVIMIENTO.etapas.map((e) => ({ ...e, meta_semanal: 5 })) }
    montar()
    await cargada()
    expect(fila("Primera").textContent).toContain("Faltan 5 para la meta de 5")
  })

  it("los montos usan la moneda y el impuesto de la empresa", async () => {
    usarRegional(PRUEBA_PERU)
    montar()
    await cargada()
    expect(screen.getByText("S/450.00")).toBeTruthy()
    expect(document.body.textContent).toContain("sin IGV")
  })
})

describe("Embudo: la conversión", () => {
  const ruta = "/embudo?vista=conversion"

  it("pide los últimos 90 días de la empresa", async () => {
    montar(ruta)
    await cargada()
    expect(pedidos()).toEqual(["/embudo/conversion?desde=2026-09-18&hasta=2026-12-16"])
    expect(screen.getByRole("button", { name: "90 días" }).getAttribute("aria-pressed")).toBe("true")
  })

  it("cada etapa dice cuántas llegaron, pasaron, siguen, se perdieron y los días", async () => {
    montar(ruta)
    await cargada()
    const celda = (nombre: string, titulo: string) => fila(nombre).querySelector(`[data-label="${titulo}"]`)?.textContent
    expect(celda("Primera", "Llegaron")).toBe("21")
    expect(celda("Primera", "Pasaron")).toContain("10 (47,6%)")
    expect(celda("Primera", "Pasaron")).toContain("Esperabas 60%")
    expect(celda("Primera", "Siguen abiertas")).toBe("2")
    expect(celda("Primera", "Perdidas sin pasar")).toBe("9")
    expect(celda("Primera", "Días en la etapa")).toContain("2 días")
    expect(celda("Primera", "Días en la etapa")).toContain("Promedio: 2,2 días, de 19 que ya salieron")
    expect(celda("Segunda", "Pasaron")).toContain("6 (100%)")
  })

  it("una etapa sin datos no dice 0 %, y la que cuenta desde un día lo dice en la hora de la empresa", async () => {
    montar(ruta)
    await cargada()
    expect(fila("Tercera").textContent).toContain("Sin datos")
    expect(fila("Tercera").textContent).not.toContain("%")
    expect(fila("Segunda").textContent).toMatch(/Cuenta desde el 12 dic 2026: 6 de las 10 que llegaron/)
    expect(fila("Primera").textContent).not.toContain("Cuenta desde")
  })

  it("señala la más débil con su porqué frente a lo esperado", async () => {
    montar(ruta)
    await cargada()
    const texto = seccion("Empieza por «Primera»").textContent
    expect(texto).toContain("De las etapas con datos suficientes, es la que más se aleja de lo que esperabas")
    expect(screen.getByText("Empieza aquí").className).toContain("text-foreground")
    expect(texto).toContain("Pasaron 10 de 21 (47,6%) y esperabas 60%")
    expect(fila("Primera").textContent).toContain("Empieza aquí")
    expect(fila("Segunda").textContent).not.toContain("Empieza aquí")
  })

  it("no contradice a la tabla si otra etapa está más baja pero tiene pocos datos", async () => {
    conversion = {
      ...CONVERSION,
      etapas: [
        CONVERSION.etapas[0],
        etapa("b", "Segunda", { llegaron: 4, base: 4, avanzaron: 0, abiertas: 1, perdidas: 3, conversion_pct: 0, conversion_esperada_pct: 60 }),
      ],
    }
    montar(ruta)
    await cargada()
    expect(fila("Segunda").textContent).toContain("0 (0%)")
    expect(seccion("Empieza por «Primera»").textContent).toContain("De las etapas con datos suficientes")
  })

  it("«Cuenta desde» solo sale si deja a alguna fuera", async () => {
    conversion = { ...CONVERSION, etapas: [etapa("a", "Primera", { desde: "2026-12-13T03:00:00+00:00" })] }
    montar(ruta)
    await cargada()
    expect(fila("Primera").textContent).not.toContain("Cuenta desde")
  })

  it("sin valores esperados dice que es la que menos deja pasar", async () => {
    conversion = {
      ...CONVERSION,
      etapas: CONVERSION.etapas.map((e) => ({ ...e, conversion_esperada_pct: null })),
      mas_debil: { codigo: "a", motivo: "menor_conversion" },
    }
    montar(ruta)
    await cargada()
    const texto = seccion("Empieza por «Primera»").textContent
    expect(texto).toContain("De las etapas con datos suficientes, es la que menos oportunidades deja pasar")
    expect(texto).not.toContain("esperabas")
  })

  it.each([
    ["pocos_datos", 60, "Aún hay pocos datos", "Solo se comparan las etapas con una conversión esperada"],
    ["pocos_datos", null, "Aún hay pocos datos", "al menos 10 oportunidades"],
    ["segun_lo_esperado", 60, "Vas según lo que esperabas", "por debajo"],
    ["segun_lo_esperado", null, "Ninguna etapa se queda atrás", "todas las oportunidades pasaron"],
  ] as const)("estado %s con esperada %s", async (estado_debil, esperada, titulo, texto) => {
    conversion = {
      ...CONVERSION,
      // Solo la primera llega a las 10 que hacen falta para comparar.
      etapas: CONVERSION.etapas
        .slice(0, estado_debil === "segun_lo_esperado" ? 1 : undefined)
        .map((e) => ({ ...e, conversion_esperada_pct: esperada })),
      mas_debil: null,
      estado_debil,
    }
    montar(ruta)
    await cargada()
    expect(seccion(titulo).textContent).toContain(texto)
    expect(screen.queryByText("Empieza aquí")).toBeNull()
  })

  it.each([
    [60, "Las etapas que se pueden comparar van como esperabas"],
    [null, "De las etapas que se pueden comparar, ninguna se queda atrás"],
  ])("si alguna no se puede comparar, el título no habla de todas (esperada %s)", async (esperada, titulo) => {
    conversion = {
      ...CONVERSION,
      etapas: [...CONVERSION.etapas.map((e) => ({ ...e, conversion_esperada_pct: esperada })), etapa("z", "Corta", { base: 2, conversion_esperada_pct: esperada })],
      mas_debil: null,
      estado_debil: "segun_lo_esperado",
    }
    montar(ruta)
    await cargada()
    expect(seccion(titulo)).toBeTruthy()
  })

  it("dónde se pierden, con sus motivos y las que no tienen etapa conocida al final", async () => {
    montar(ruta)
    await cargada()
    expect(seccion("Dónde se pierden").textContent).toMatch(
      /Primera.*9.*Sin motivo.*6.*Precio.*3.*Sin etapa conocida.*1.*Precio.*1/,
    )
  })

  it("las perdidas de la tabla y las de «Dónde se pierden» no llevan el mismo rótulo, y dice por qué difieren", async () => {
    montar(ruta)
    await cargada()
    const donde = seccion("Dónde se pierden").textContent
    expect(donde).toContain("9 se perdieron desde aquí")
    expect(donde).toMatch(/Sin etapa conocida1 se perdió(?! desde)/)
    expect(donde).toContain("Puede no coincidir con «Perdidas sin pasar»")
    expect(donde).not.toContain("retrocedido")
    expect(donde).not.toMatch(/\d perdidas?/)
  })

  it("no presenta las contadas como todas las creadas, y dice que «Semana» cuenta otra cosa", async () => {
    montar(ruta)
    await cargada()
    expect(seccion("De una etapa a la siguiente").textContent).toContain("21 oportunidades con el recorrido completo, de las creadas del")
    expect(seccion("Qué cuenta este reporte").textContent).toContain("«Semana» cuenta lo que se cerró esa semana: sus ganadas no cuadran con estas")
  })

  it("los avisos dicen qué no cuenta y que la «Conversión» del Dashboard es otra", async () => {
    montar(ruta)
    await cargada()
    const texto = seccion("Qué cuenta este reporte").textContent
    expect(texto).toMatch(/Hay historial desde el 8 dic 2026.*Solo se cuentan las creadas desde entonces\./)
    expect(texto).not.toContain("pocas")
    expect(texto).toContain("4 oportunidades son anteriores al historial y no se cuentan: no se sabe por qué etapas pasaron")
    expect(texto).toContain("1 venta entró ya ganada desde un contrato ($300,00) y no se cuenta")
    expect(texto).toMatch(/«Conversión» del Dashboard es otra cosa: las ganadas entre las cerradas/)
  })

  it("sin nada que avisar solo queda la diferencia con el Dashboard", async () => {
    conversion = { ...CONVERSION, historial_desde: null, sin_historial_completo: 0, nacidas_ganadas: { cantidad: 0, valor: 0 } }
    montar(ruta)
    await cargada()
    const texto = seccion("Qué cuenta este reporte").textContent
    expect(texto).not.toMatch(/historial|desde un contrato/)
    expect(texto).toContain("Dashboard")
  })

  it("sin oportunidades: pantalla vacía sin porcentajes, con los avisos y la salida a un año", async () => {
    conversion = {
      ...CONVERSION, total: 0, perdidas_desde: [], mas_debil: null, estado_debil: "pocos_datos",
      etapas: CONVERSION.etapas.map((e) => ({ ...e, llegaron: 0, base: 0, avanzaron: 0, abiertas: 0, perdidas: 0, conversion_pct: null })),
    }
    montar(ruta)
    expect(await screen.findByText("Sin oportunidades que contar en este período")).toBeTruthy()
    expect(screen.queryByRole("table")).toBeNull()
    expect(document.body.textContent).not.toMatch(/\d%/)
    expect(screen.getByText(/4 oportunidades son anteriores/)).toBeTruthy()
    pulsar("Ver 365 días")
    expect(ubicacion).toBe("/embudo?vista=conversion&periodo=365")
    await waitFor(() => expect(pedidos().at(-1)).toBe("/embudo/conversion?desde=2025-12-17&hasta=2026-12-16"))
  })

  it("el período vive en la dirección, también con fechas propias, y se puede volver atrás", async () => {
    montar(ruta)
    await cargada()
    pulsar("30 días")
    await waitFor(() => expect(pedidos().at(-1)).toBe("/embudo/conversion?desde=2026-11-17&hasta=2026-12-16"))
    pulsar("Elegir fechas")
    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-10-01" } })
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-10-31" } })
    expect(pedidos()).toHaveLength(2)
    pulsar("Ver fechas")
    await waitFor(() => expect(pedidos().at(-1)).toBe("/embudo/conversion?desde=2026-10-01&hasta=2026-10-31"))
    expect(ubicacion).toBe("/embudo?vista=conversion&desde=2026-10-01&hasta=2026-10-31")
    act(() => navegar(-1))
    expect(ubicacion).toBe("/embudo?vista=conversion&periodo=30")
    expect(screen.queryByLabelText("Desde")).toBeNull()
  })

  it("un período que el servidor rechaza muestra su texto", async () => {
    apiFetch.mockRejectedValue(new ApiError(422, "Elige un período de hasta 400 días."))
    montar("/embudo?vista=conversion&desde=2024-01-01&hasta=2026-01-01")
    expect((await screen.findByRole("alert")).textContent).toContain("hasta 400 días")
    expect((screen.getByLabelText("Desde") as HTMLInputElement).value).toBe("2024-01-01")
  })

  it("cambiar de pestaña conserva la semana y el período", async () => {
    montar("/embudo?dia=2026-12-09&periodo=30")
    await cargada()
    irA("Conversión")
    expect(ubicacion).toBe("/embudo?dia=2026-12-09&periodo=30&vista=conversion")
    await waitFor(() => expect(pedidos().at(-1)).toContain("/embudo/conversion?desde=2026-11-17"))
    await cargada()
    irA("Semana")
    expect(ubicacion).toBe("/embudo?dia=2026-12-09&periodo=30")
  })
})

describe("Embudo: quién entra", () => {
  function ir(quien: Perfil) {
    useAuthStore.setState({ session: { user: { id: "p1" } } as never, user: { id: "p1" } as never, perfil: quien, loading: false })
    render(
      <ThemeProvider defaultTheme="light" storageKey="test-theme">
        <MemoryRouter initialEntries={["/embudo"]}>
          <AppRoutes />
        </MemoryRouter>
      </ThemeProvider>,
    )
  }

  it("marketing vuelve al inicio sin pedir el reporte", async () => {
    ir(perfil({ equipo: "marketing" }))
    expect(await screen.findByText("pagina inicio")).toBeTruthy()
    expect(pedidos()).toEqual([])
    expect(document.querySelector('a[href="/embudo"]')).toBeNull()
  })

  it("ventas entra, y en el menú va después de Dashboard", async () => {
    ir(VENDEDOR)
    expect(await screen.findByRole("heading", { level: 1, name: "Embudo" })).toBeTruthy()
    const enlaces = Array.from(document.querySelectorAll("nav a")).map((a) => a.getAttribute("href"))
    expect(enlaces[enlaces.indexOf("/dashboard") + 1]).toBe("/embudo")
  })
})
