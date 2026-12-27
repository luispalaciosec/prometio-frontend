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
import { PRUEBA_PERU, sinRegional } from "@/test/regional"
import type { Perfil } from "@/types/perfil"
import type { EstadoPuestaEnMarcha } from "@/types/puesta-en-marcha"

const apiFetch = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiFetch,
}))

type Fila = Record<string, unknown>

let puesta: EstadoPuestaEnMarcha
let config: Fila
let tarifas: Fila[]
/** Cuántas escrituras de tarifas fallan todavía, y con qué. */
let fallosTarifa: Error[]
/** El alta se guarda aunque se pierda la respuesta. */
let respuestaPerdida: boolean
/** Relecturas de la lista que fallan, después de la primera. */
let fallaRelectura: boolean

const DISENO = {
  id: "t1", nombre_rol: "Diseño", modelo: "por_hora", costo_hora: 20.5, costo_mensual: null, costo_evento: null,
}

/** Lo que tarda cada respuesta: ninguna prueba debe contar con que sea instantánea. */
const DEMORA_MS = 3

const enviados = (metodo: string, ruta: string) =>
  apiFetch.mock.calls
    .filter(([path, init]) => path === ruta && (init as RequestInit | undefined)?.method === metodo)
    .map(([, init]) => JSON.parse(String((init as RequestInit).body ?? "null")) as Fila)
const url = () => window.location.pathname + window.location.search
/** Como un clic de verdad: el botón se queda con el foco. */
const pulsar = (name: string | RegExp) => {
  const boton = screen.getByRole("button", { name })
  boton.focus()
  fireEvent.click(boton)
}
const campo = (name: string | RegExp) => screen.getByLabelText<HTMLInputElement>(name)
const escribir = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } })
const lista = () => screen.getByRole("region", { name: "Tus puestos" })
const nuevo = () => within(screen.getByRole("group", { name: "Agregar un puesto" }))

async function montar(parte = 1) {
  window.history.replaceState(null, "", `/puesta-en-marcha?paso=precios${parte > 1 ? `&parte=${parte}` : ""}`)
  useAuthStore.setState({
    session: { user: { id: "p1" } } as never,
    user: { id: "p1" } as never,
    perfil: {
      id: "p1", organizacion_id: "org-1", equipo: "administrativo", nombre_completo: "Ana", email: "a@x.com", rol_ventas: null,
    } as Perfil,
    loading: false,
  })
  render(
    <ThemeProvider defaultTheme="light" storageKey="test-theme">
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </ThemeProvider>,
  )
  await screen.findByRole("heading", { level: 2, name: parte > 1 ? "Cuánto te cuesta cada puesto de trabajo" : "Tus precios" })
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
  sinRegional()
  reiniciarModulos()
  reiniciarPuestaEnMarcha()
  puesta = estadoPuesta({ uso: "listo", empresa: "listo", marca: "listo", modulos: "listo", servicios: "listo" })
  config = {
    pais: "EC", moneda: "USD", nombre_impuesto: "IVA", formato_numeros: "coma", modulo_proveedores: false,
    tasa_impuesto_pct: 15, umbral_descuento_aprobacion_pct: 10, margen_agencia_default_pct: 30,
    aprobar_descuento_directo: true,
  }
  tarifas = []
  fallosTarifa = []
  respuestaPerdida = false
  fallaRelectura = false
  let lecturas = 0
  apiFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    await new Promise((resolve) => setTimeout(resolve, DEMORA_MS))
    const cuerpo = (init?.body ? JSON.parse(String(init.body)) : {}) as Fila
    if (path === "/config/general") return (config = { ...config, ...cuerpo })
    if (path.startsWith("/config/tarifas-internas")) {
      const id = path.split("/")[3]
      if (!init?.method) {
        lecturas += 1
        if (fallaRelectura && lecturas > 1) throw new TypeError("Failed to fetch")
        return [...tarifas]
      }
      const fallo = fallosTarifa.shift()
      if (fallo && !respuestaPerdida) throw fallo
      if (init.method === "DELETE") {
        tarifas = tarifas.filter((t) => t.id !== id)
        return undefined
      }
      const fila = id ? { ...tarifas.find((t) => t.id === id), ...cuerpo } : { id: `t${tarifas.length + 1}`, ...cuerpo }
      tarifas = id ? tarifas.map((t) => (t.id === id ? fila : t)) : [...tarifas, fila]
      if (fallo) throw fallo
      return fila
    }
    if (path === "/puesta-en-marcha") return puesta
    if (path === "/puesta-en-marcha/precios") {
      const estados = Object.fromEntries(puesta.pasos.map((p) => [p.clave, p.estado]))
      return (puesta = estadoPuesta({ ...estados, precios: "listo" }))
    }
    return []
  })
})

describe("Tus precios: impuesto y descuentos", () => {
  it("sin Proveedores no hay margen ni se manda, y «12,5» se guarda como 12.5", async () => {
    await montar()
    expect(screen.queryByLabelText(/^Margen/)).toBeNull()
    expect(campo(/^IVA/).value).toBe("15")
    escribir(campo(/^IVA/), "12,5")
    pulsar("Guardar y continuar")
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=precios&parte=2"))
    expect(enviados("PATCH", "/config/general")).toEqual([{ tasa_impuesto_pct: 12.5 }])
    // Es la primera parte: el paso todavía no se confirma.
    expect(enviados("PATCH", "/puesta-en-marcha/precios")).toEqual([])
  })

  it("con Proveedores, el ejemplo sigue lo que se escribe y el margen se guarda", async () => {
    config.modulo_proveedores = true
    await montar()
    expect(screen.getByText("Si algo te cuesta 100, lo vendes en 130.")).toBeTruthy()
    escribir(campo(/^Margen/), "42,5")
    expect(screen.getByText("Si algo te cuesta 100, lo vendes en 142,5.")).toBeTruthy()
    escribir(campo(/^Margen/), "")
    expect(screen.queryByText(/Si algo te cuesta 100/)).toBeNull()
    escribir(campo(/^Margen/), "150")
    expect(screen.getByRole("link", { name: "Márgenes e impuestos" }).getAttribute("href")).toBe("/configuracion/margenes")
    pulsar("Guardar y continuar")
    await waitFor(() => expect(url()).toContain("parte=2"))
    expect(enviados("PATCH", "/config/general")).toEqual([{ margen_agencia_default_pct: 150 }])
  })

  it("fuera de 0 a 100, o vacío, no se envía y el foco va al primer campo por corregir", async () => {
    config.modulo_proveedores = true
    await montar()
    escribir(campo(/^IVA/), "")
    escribir(campo(/^Descuento/), "101")
    escribir(campo(/^Margen/), "-1")
    pulsar("Guardar y continuar")
    await waitFor(() => expect(document.activeElement).toBe(campo(/^IVA/)))
    expect(screen.getAllByText("Escribe un porcentaje entre 0 y 100.")).toHaveLength(2)
    expect(screen.getByText("Escribe un porcentaje de 0 o más.")).toBeTruthy()
    // Al corregirlo deja de marcarse.
    escribir(campo(/^IVA/), "0")
    expect(campo(/^IVA/).getAttribute("aria-invalid")).toBeNull()
    pulsar("Guardar y continuar")
    await waitFor(() => expect(document.activeElement).toBe(campo(/^Descuento/)))
    expect(enviados("PATCH", "/config/general")).toEqual([])
  })

  it("un porcentaje que se lee de dos formas pide aclararlo, no un rango", async () => {
    await montar()
    escribir(campo(/^IVA/), "12,500")
    pulsar("Guardar y continuar")
    expect(await screen.findByText(/El porcentaje «12,500» se puede leer de dos formas/)).toBeTruthy()
    expect(screen.queryByText(/entre 0 y 100/)).toBeNull()
    expect(enviados("PATCH", "/config/general")).toEqual([])
  })

  it("un porcentaje ya guardado que se leería de dos formas no impide cambiar otro", async () => {
    Object.assign(config, { modulo_proveedores: true, margen_agencia_default_pct: 33.333 })
    await montar()
    expect(campo(/^Margen/).value).toBe("33,333")
    expect(screen.getByText("Si algo te cuesta 100, lo vendes en 133,33.")).toBeTruthy()
    escribir(campo(/^IVA/), "12")
    pulsar("Guardar y continuar")
    await waitFor(() => expect(url()).toContain("parte=2"))
    expect(enviados("PATCH", "/config/general")).toEqual([{ tasa_impuesto_pct: 12 }])
  })

  it("si ya hay una comisión, el ejemplo lo dice", async () => {
    Object.assign(config, { modulo_proveedores: true, comision_agencia_default_min_pct: 13 })
    await montar()
    expect(screen.getByText("Si algo te cuesta 100, lo vendes en 130. Además se suma tu comisión de 13 %.")).toBeTruthy()
  })

  it("la aprobación por bajar del catálogo se manda solo si cambió; sin cambios no se manda nada", async () => {
    await montar()
    fireEvent.click(screen.getByRole("switch", { name: /precio de tus servicios/ }))
    pulsar("Guardar y continuar")
    await waitFor(() => expect(url()).toContain("parte=2"))
    expect(enviados("PATCH", "/config/general")).toEqual([{ aprobar_descuento_directo: false }])
    // Volver a la primera parte muestra lo guardado, y seguir sin tocar nada no guarda otra vez.
    await screen.findByRole("heading", { level: 2, name: "Cuánto te cuesta cada puesto de trabajo" })
    act(() => window.history.back())
    const interruptor = await screen.findByRole("switch", { name: /precio de tus servicios/ })
    expect(interruptor.getAttribute("aria-checked")).toBe("false")
    pulsar("Guardar y continuar")
    await screen.findByRole("heading", { level: 2, name: "Cuánto te cuesta cada puesto de trabajo" })
    expect(enviados("PATCH", "/config/general")).toHaveLength(1)
  })

  const AVISO_FABRICA = /viene puesto de fábrica/

  it("fuera de Ecuador, con el 15 % de fábrica, avisa junto al campo y no bloquea", async () => {
    Object.assign(config, PRUEBA_PERU)
    await montar()
    const aviso = await screen.findByText(
      "Este 15 % viene puesto de fábrica y es el de Ecuador. Escribe el IGV que cobras en Perú.",
    )
    expect(campo(/^IGV/).getAttribute("aria-describedby")?.split(" ")).toContain(aviso.id)
    expect(screen.queryByText(/Si no cambias nada, se usan los porcentajes/)).toBeNull()
    expect(screen.getByText(/^Si no cambias nada, se suma un 15 % de IGV/)).toBeTruthy()
    escribir(campo(/^IGV/), "18")
    expect(screen.queryByText(AVISO_FABRICA)).toBeNull()
    expect(screen.getByText(/Si no cambias nada, se usan los porcentajes/)).toBeTruthy()
    escribir(campo(/^IGV/), "15")
    expect(screen.getByText(AVISO_FABRICA)).toBeTruthy()
    pulsar("Guardar y continuar")
    await waitFor(() => expect(url()).toContain("parte=2"))
  })

  it.each([
    ["en Ecuador", {}],
    ["en otro país con su propia tasa", { ...PRUEBA_PERU, tasa_impuesto_pct: 18 }],
  ])("%s no avisa del 15 %% de fábrica", async (_caso, cambios) => {
    Object.assign(config, cambios)
    await montar()
    expect(screen.queryByText(AVISO_FABRICA)).toBeNull()
  })

  it("en Perú pide el IGV y muestra los decimales con punto", async () => {
    Object.assign(config, PRUEBA_PERU, { tasa_impuesto_pct: 10.5 })
    await montar()
    await waitFor(() => expect(campo(/^IGV/).value).toBe("10.5"))
    expect(screen.queryByLabelText(/^IVA/)).toBeNull()
  })
})

describe("Tus precios: cuánto te cuesta cada puesto", () => {
  it("es opcional: sin puestos se confirma y sigue", async () => {
    await montar(2)
    pulsar("Continuar")
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=equipo"))
    expect(enviados("PATCH", "/puesta-en-marcha/precios")).toEqual([{ estado: "confirmado" }])
  })

  it("una tarifa que falla conserva lo escrito; al reintentar se agrega una sola vez", async () => {
    fallosTarifa = [new ApiError(503, "Sin servicio.")]
    await montar(2)
    escribir(nuevo().getByLabelText("Puesto"), "Diseño")
    fireEvent.click(nuevo().getByRole("radio", { name: "Por mes" }))
    escribir(nuevo().getByLabelText("Costo por mes"), "1500,50")
    pulsar("Agregar este puesto")
    expect((await screen.findByRole("alert")).textContent).toBe("Sin servicio.")
    expect(nuevo().getByLabelText<HTMLInputElement>("Puesto").value).toBe("Diseño")
    expect(nuevo().getByLabelText<HTMLInputElement>("Costo por mes").value).toBe("1500,50")

    await screen.findByRole("button", { name: "Agregar este puesto" })
    pulsar("Agregar este puesto")
    expect(await within(lista()).findByText("Diseño")).toBeTruthy()
    expect(within(lista()).getByText("$1.500,50 / mes")).toBeTruthy()
    expect(tarifas).toEqual([
      { id: "t1", nombre_rol: "Diseño", modelo: "por_sueldo", costo_hora: null, costo_mensual: 1500.5, costo_evento: null },
    ])
    await waitFor(() => expect(nuevo().getByLabelText<HTMLInputElement>("Puesto").value).toBe(""))
    await waitFor(() => expect(document.activeElement).toBe(nuevo().getByLabelText("Puesto")))
  })

  it("si se perdió la respuesta pero sí se guardó, queda como agregada: sin error y con el formulario vacío", async () => {
    fallosTarifa = [new TypeError("Failed to fetch")]
    respuestaPerdida = true
    await montar(2)
    escribir(nuevo().getByLabelText("Puesto"), "Diseño")
    escribir(nuevo().getByLabelText("Costo por hora"), "20")
    pulsar("Agregar este puesto")
    expect(await within(lista()).findByText("Diseño")).toBeTruthy()
    await waitFor(() => expect(nuevo().getByLabelText<HTMLInputElement>("Puesto").value).toBe(""))
    expect(screen.queryByRole("alert")).toBeNull()
    pulsar("Continuar")
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=equipo"))
    expect(enviados("POST", "/config/tarifas-internas")).toHaveLength(1)
  })

  it("al corregir, si se perdió la respuesta pero lo guardado ya coincide, cierra la edición", async () => {
    tarifas = [DISENO]
    fallosTarifa = [new TypeError("Failed to fetch")]
    respuestaPerdida = true
    await montar(2)
    pulsar("Corregir Diseño")
    escribir(within(lista()).getByLabelText("Costo por hora"), "25")
    pulsar("Guardar")
    expect(await within(lista()).findByText("$25,00 / h")).toBeTruthy()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("si tampoco se puede volver a leer la lista, lo dice y conserva lo escrito", async () => {
    fallosTarifa = [new TypeError("Failed to fetch")]
    respuestaPerdida = true
    fallaRelectura = true
    await montar(2)
    escribir(nuevo().getByLabelText("Puesto"), "Diseño")
    escribir(nuevo().getByLabelText("Costo por hora"), "20")
    pulsar("Agregar este puesto")
    expect((await screen.findByRole("alert")).textContent).toContain("Tampoco pudimos leer tu lista")
    expect(nuevo().getByLabelText<HTMLInputElement>("Puesto").value).toBe("Diseño")
  })

  it("no repite un puesto, pero deja corregir el costo del mismo", async () => {
    tarifas = [{ ...DISENO, costo_hora: 20.125 }, { ...DISENO, id: "t2", nombre_rol: "Montaje" }]
    await montar(2)
    escribir(nuevo().getByLabelText("Puesto"), " diseno ")
    escribir(nuevo().getByLabelText("Costo por hora"), "20")
    pulsar("Agregar este puesto")
    expect(screen.getByText("Ya tienes un puesto con ese nombre.")).toBeTruthy()
    expect(document.activeElement).toBe(nuevo().getByLabelText("Puesto"))
    expect(enviados("POST", "/config/tarifas-internas")).toEqual([])

    // El costo guardado, «20,125», se leería de dos formas: si no se toca, no estorba.
    pulsar("Corregir Diseño")
    escribir(within(lista()).getByLabelText("Puesto"), "Diseño gráfico")
    pulsar("Guardar")
    expect(await within(lista()).findByText("Diseño gráfico")).toBeTruthy()
    expect(enviados("PATCH", "/config/tarifas-internas/t1")[0]).toMatchObject({ costo_hora: 20.125 })
  })

  it("un doble clic agrega un solo puesto", async () => {
    await montar(2)
    escribir(nuevo().getByLabelText("Puesto"), "Diseño")
    escribir(nuevo().getByLabelText("Costo por hora"), "20")
    const agregar = screen.getByRole("button", { name: "Agregar este puesto" })
    fireEvent.click(agregar)
    fireEvent.click(agregar)
    expect(await within(lista()).findByText("Diseño")).toBeTruthy()
    expect(enviados("POST", "/config/tarifas-internas")).toHaveLength(1)
  })

  it("se corrige y se quita desde la lista, sin perder lo que se escribía abajo", async () => {
    tarifas = [DISENO]
    await montar(2)
    escribir(nuevo().getByLabelText("Puesto"), "Montaje")
    pulsar("Corregir Diseño")
    const edicion = within(screen.getByRole("group", { name: "Corregir Diseño" }))
    expect(edicion.getByLabelText<HTMLInputElement>("Costo por hora").value).toBe("20,5")
    escribir(edicion.getByLabelText("Costo por hora"), "25")
    fireEvent.click(edicion.getByRole("button", { name: "Guardar" }))
    expect(await within(lista()).findByText("$25,00 / h")).toBeTruthy()
    expect(nuevo().getByLabelText<HTMLInputElement>("Puesto").value).toBe("Montaje")

    pulsar("Quitar Diseño")
    await waitFor(() => expect(within(lista()).queryByText("Diseño")).toBeNull())
    expect(tarifas).toEqual([])
  })

  it("pide el puesto y el costo, y no sigue con un puesto a medio agregar", async () => {
    await montar(2)
    pulsar("Agregar este puesto")
    expect(screen.getByText("Escribe el puesto.")).toBeTruthy()
    expect(document.activeElement).toBe(nuevo().getByLabelText("Puesto"))
    escribir(nuevo().getByLabelText("Puesto"), "Diseño")
    pulsar("Agregar este puesto")
    expect(screen.getByText("Escribe cuánto te cuesta.")).toBeTruthy()
    escribir(nuevo().getByLabelText("Costo por hora"), "1.500")
    pulsar("Agregar este puesto")
    expect(screen.getByText(/se puede leer de dos formas/)).toBeTruthy()

    pulsar("Continuar")
    expect(await screen.findByText(/Tienes un puesto sin guardar/)).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Agregar este puesto" }))
    expect(enviados("POST", "/config/tarifas-internas")).toEqual([])
    expect(enviados("PATCH", "/puesta-en-marcha/precios")).toEqual([])
  })
})
