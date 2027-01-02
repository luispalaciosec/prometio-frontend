import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { BrowserRouter } from "react-router-dom"
import { toast } from "sonner"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { AppRoutes } from "@/App"
import { ThemeProvider } from "@/components/theme-provider"
import { ApiError } from "@/lib/api-client"
import { leerSnapshotModulos, reiniciarModulos } from "@/lib/modulos-store"
import { reiniciarPuestaEnMarcha } from "@/lib/puesta-en-marcha-store"
import { leerRegional } from "@/lib/regional-store"
import { leerVendeAPersonas, reiniciarVendeAPersonas } from "@/lib/vende-a-personas-store"
import { useAuthStore } from "@/store/auth-store"
import { estadoPuesta } from "@/test/puesta-en-marcha"
import { sinRegional } from "@/test/regional"
import type { ClavePaso, EstadoPaso, EstadoPuestaEnMarcha, RespuestasUso } from "@/types/puesta-en-marcha"
import type { Perfil } from "@/types/perfil"

const apiFetch = vi.hoisted(() => vi.fn())
vi.mock("@/pages/HomePage", () => ({ HomePage: () => <p>pagina inicio</p> }))
vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiFetch,
}))

const RESPUESTAS: RespuestasUso = {
  equipo: "equipo",
  cobro: ["mes"],
  proveedores: true,
  clientes: ["empresas", "personas"],
  origen: ["linkedin"],
}

const EC = {
  codigo: "EC", nombre: "Ecuador", moneda: "USD", zonas: [{ zona: "America/Guayaquil", nombre: "Guayaquil" }],
  formato_numeros: "coma", nombre_impuesto: "IVA", nombre_id_fiscal: "RUC", prefijo_telefono: "593",
}
const CO = {
  codigo: "CO", nombre: "Colombia", moneda: "COP", zonas: [{ zona: "America/Bogota", nombre: "Bogotá" }],
  formato_numeros: "coma", nombre_impuesto: "IVA", nombre_id_fiscal: "NIT", prefijo_telefono: "57",
}
const CATALOGO = {
  paises: [EC, CO],
  monedas: [
    { codigo: "USD", nombre: "Dólar estadounidense", simbolo: "$", decimales: 2 },
    { codigo: "COP", nombre: "Peso colombiano", simbolo: "$", decimales: 0 },
  ],
  zonas: [...EC.zonas, ...CO.zonas],
}
const APAGADOS = {
  modulo_seo: false, modulo_atribucion: false, modulo_medicion_ads: false, modulo_linkedin: false, modulo_tv: false,
  modulo_medios: false, modulo_contifico: false, modulo_salud: false, modulo_proveedores: false,
}

let puesta: EstadoPuestaEnMarcha
let config: Record<string, unknown>
let org: Record<string, unknown>
/** Rutas cuyo PATCH falla. */
let fallan: Set<string>

const enviados = (ruta: string) =>
  apiFetch.mock.calls
    .filter(([path, init]) => path === ruta && (init as RequestInit | undefined)?.method === "PATCH")
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)) as Record<string, unknown>)
const url = () => window.location.pathname + window.location.search
const continuar = () => fireEvent.click(screen.getByRole("button", { name: /^(Guardar y continuar|Continuar)$/ }))
const titulo = (nombre: string | RegExp) => screen.findByRole("heading", { level: 2, name: nombre })
const interruptor = (nombre: RegExp) => screen.getByRole("switch", { name: nombre })
const encendido = (nombre: RegExp) => interruptor(nombre).getAttribute("aria-checked")

function montar(ruta: string) {
  window.history.replaceState(null, "", ruta)
  useAuthStore.setState({
    session: { user: { id: "p1" } } as never,
    user: { id: "p1" } as never,
    perfil: {
      id: "p1", organizacion_id: "org-1", equipo: "administrativo", nombre_completo: "Ana", email: "a@x.com", rol_ventas: null,
    } as Perfil,
    loading: false,
  })
  return render(
    <ThemeProvider defaultTheme="light" storageKey="test-theme">
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </ThemeProvider>,
  )
}

function conEstado(estados: Partial<Record<ClavePaso, EstadoPaso>>, respuestas: RespuestasUso | null = null) {
  puesta = estadoPuesta(estados, { respuestas })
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
  reiniciarVendeAPersonas()
  reiniciarPuestaEnMarcha()
  fallan = new Set()
  puesta = estadoPuesta()
  config = {
    pais: "EC", pais_nombre: "Ecuador", moneda: "USD", zona_horaria: "America/Guayaquil", formato_numeros: "coma",
    nombre_impuesto: "IVA", nombre_id_fiscal: "RUC", prefijo_telefono: "593", moneda_editable: true,
    vende_a_personas: false, ...APAGADOS,
  }
  org = {
    id: "org-1", nombre: "Taller Sol", descripcion_negocio: null, email: null, telefono: null, sitio_web_url: null,
    logo_url: null, logo_url_oscuro: null, color_primario: "#112233", color_secundario: null, color_terciario: null,
    color_cuaternario: null, documentos_tipografia: "sistema", hoja_modo: "ninguna", hoja_tamano: "a4",
    hoja_margen_superior_cm: 4, hoja_margen_inferior_cm: 2.6, tiene_hoja: false,
  }
  apiFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    const cuerpo = init?.method === "PATCH" ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null
    if (cuerpo && fallan.has(path)) throw new ApiError(503, "No se pudo guardar ahora.")
    if (path === "/config/general") return (config = { ...config, ...cuerpo })
    if (path === "/organizacion") return (org = { ...org, ...cuerpo })
    if (path === "/config/paises") return CATALOGO
    if (path === "/puesta-en-marcha") return puesta
    if (path.startsWith("/puesta-en-marcha/")) {
      const estados = Object.fromEntries(puesta.pasos.map((p) => [p.clave, p.estado]))
      return (puesta = estadoPuesta(
        { ...estados, [path.split("/")[2]]: cuerpo?.estado === "confirmado" ? "listo" : "despues" },
        { respuestas: (cuerpo?.respuestas as RespuestasUso | undefined) ?? puesta.respuestas },
      ))
    }
    return []
  })
})

describe("Cómo usarás prometIO", () => {
  const elegir = (rol: "radio" | "checkbox", nombre: string | RegExp) => fireEvent.click(screen.getByRole(rol, { name: nombre }))

  it("cinco preguntas, una por pantalla, y las respuestas van juntas al final sin encender nada", async () => {
    montar("/puesta-en-marcha?paso=uso")
    await titulo("¿Vendes solo o con un equipo?")
    elegir("radio", "Con un equipo")
    continuar()
    await titulo("¿Cómo cobras?")
    elegir("checkbox", "Por unidad")
    elegir("checkbox", "Precio fijo")
    continuar()
    await titulo("¿Trabajas con proveedores?")
    elegir("radio", "No")
    continuar()
    await titulo("¿A quién le vendes?")
    elegir("checkbox", "A personas")
    continuar()
    await titulo("¿De dónde te llegan los clientes?")
    elegir("checkbox", "De anuncios")
    expect(enviados("/puesta-en-marcha/uso")).toEqual([])
    continuar()
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=empresa"))
    expect(enviados("/puesta-en-marcha/uso")).toEqual([
      {
        estado: "confirmado",
        respuestas: {
          equipo: "equipo", cobro: ["proyecto", "unidad"], proveedores: false, clientes: ["personas"], origen: ["anuncios"],
        },
      },
    ])
    expect(enviados("/config/general")).toEqual([])
  })

  it("sin responder no continúa: lo dice y enfoca la primera opción", async () => {
    montar("/puesta-en-marcha?paso=uso")
    await titulo("¿Vendes solo o con un equipo?")
    continuar()
    expect((await screen.findByRole("alert")).textContent).toBe("Elige una opción para continuar.")
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Vendo solo" }))
    elegir("radio", "Vendo solo")
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("el error de una pregunta no sale en otra", async () => {
    montar("/puesta-en-marcha?paso=uso")
    await titulo("¿Vendes solo o con un equipo?")
    elegir("radio", "Vendo solo")
    continuar()
    await titulo("¿Cómo cobras?")
    continuar()
    await screen.findByRole("alert")
    act(() => window.history.back())
    await titulo("¿Vendes solo o con un equipo?")
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("al recargar a la mitad vuelve a la primera sin contestar", async () => {
    montar("/puesta-en-marcha?paso=uso&parte=4")
    await titulo("¿Vendes solo o con un equipo?")
    expect(url()).toBe("/puesta-en-marcha?paso=uso")
  })

  it("si ya contestó, cada pregunta llega con su respuesta", async () => {
    conEstado({ uso: "listo" }, RESPUESTAS)
    montar("/puesta-en-marcha?paso=uso&parte=3")
    await titulo("¿Trabajas con proveedores?")
    expect(screen.getByRole("radio", { name: "Sí" }).getAttribute("aria-checked")).toBe("true")
  })

  it("Atrás entre preguntas no avisa ni pierde lo elegido; irse a otro paso sí avisa", async () => {
    montar("/puesta-en-marcha?paso=uso")
    await titulo("¿Vendes solo o con un equipo?")
    elegir("radio", "Con un equipo")
    continuar()
    await titulo("¿Cómo cobras?")
    act(() => window.history.back())
    await titulo("¿Vendes solo o con un equipo?")
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.getByRole("radio", { name: "Con un equipo" }).getAttribute("aria-checked")).toBe("true")
    fireEvent.click(screen.getAllByRole("link", { name: /Tu marca/ })[0])
    expect(await screen.findByText("¿Salir sin guardar?")).toBeTruthy()
  })
})

describe("Tu empresa", () => {
  const descripcion = () => screen.getByLabelText("¿A qué se dedica tu empresa?") as HTMLTextAreaElement

  async function elegirColombia() {
    const select = await screen.findByRole("combobox", { name: "País" })
    fireEvent.pointerDown(select, { button: 0, ctrlKey: false, pointerType: "mouse" })
    fireEvent.click(await screen.findByRole("option", { name: "Colombia" }))
  }

  it("sin descripción no continúa y enfoca el campo", async () => {
    montar("/puesta-en-marcha?paso=empresa")
    await screen.findByLabelText("¿A qué se dedica tu empresa?")
    continuar()
    expect((await screen.findByRole("alert")).textContent).toBe("Escribe a qué se dedica tu empresa.")
    expect(document.activeElement).toBe(descripcion())
    expect(enviados("/organizacion")).toEqual([])
    expect(url()).toBe("/puesta-en-marcha?paso=empresa")
  })

  it("guarda solo lo que cambió y pasa a la parte 2 sin confirmar el paso", async () => {
    montar("/puesta-en-marcha?paso=empresa")
    await screen.findByLabelText("¿A qué se dedica tu empresa?")
    fireEvent.change(descripcion(), { target: { value: "Arreglamos autos." } })
    fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "099" } })
    continuar()
    await titulo("Tu país y tu moneda")
    expect(enviados("/organizacion")).toEqual([{ descripcion_negocio: "Arreglamos autos.", telefono: "099" }])
    expect(enviados("/puesta-en-marcha/empresa")).toEqual([])
    expect(url()).toBe("/puesta-en-marcha?paso=empresa&parte=2")
  })

  it("si falla al guardar se queda, conserva lo escrito y muestra el error", async () => {
    fallan.add("/organizacion")
    montar("/puesta-en-marcha?paso=empresa")
    await screen.findByLabelText("¿A qué se dedica tu empresa?")
    fireEvent.change(descripcion(), { target: { value: "Arreglamos autos." } })
    continuar()
    expect((await screen.findByRole("alert")).textContent).toBe("No se pudo guardar ahora.")
    expect(descripcion().value).toBe("Arreglamos autos.")
    expect(url()).toBe("/puesta-en-marcha?paso=empresa")
  })

  it("seguir sin cambios no manda PATCH de país y confirma el paso", async () => {
    montar("/puesta-en-marcha?paso=empresa&parte=2")
    await screen.findByRole("combobox", { name: "País" })
    expect(screen.getByText(/La moneda ya no se podrá cambiar cuando tengas una cotización enviada, un contrato o una venta ganada/)).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Guardar cambios" })).toBeNull()
    continuar()
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=marca"))
    expect(enviados("/config/general")).toEqual([])
    expect(enviados("/puesta-en-marcha/empresa")).toEqual([{ estado: "confirmado" }])
  })

  it("cambiar la moneda lleva a la marca aunque la app se vuelva a montar", async () => {
    conEstado({ uso: "listo" })
    montar("/puesta-en-marcha?paso=empresa&parte=2")
    await elegirColombia()
    const antes = document.querySelector("form")
    continuar()
    fireEvent.click(await screen.findByRole("button", { name: "Guardar y cambiar la moneda" }))
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=marca"))
    await titulo("Tu marca")
    expect(leerRegional().moneda).toBe("COP")
    expect(antes?.isConnected).toBe(false)
    expect(enviados("/config/general")).toHaveLength(1)
    expect(enviados("/puesta-en-marcha/empresa")).toEqual([{ estado: "confirmado" }])
  })

  it("si cambia la moneda pero falla la confirmación, se queda en el país con el error", async () => {
    fallan.add("/puesta-en-marcha/empresa")
    montar("/puesta-en-marcha?paso=empresa&parte=2")
    await elegirColombia()
    continuar()
    fireEvent.click(await screen.findByRole("button", { name: "Guardar y cambiar la moneda" }))
    expect((await screen.findByRole("alert")).textContent).toBe("No se pudo guardar ahora.")
    expect(url()).toBe("/puesta-en-marcha?paso=empresa&parte=2")
    // Al repetir, el país ya está guardado: solo falta confirmar.
    fallan.clear()
    await screen.findByRole("combobox", { name: "País" })
    continuar()
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=marca"))
    expect(enviados("/config/general")).toHaveLength(1)
  })

  it("cancelar el cambio de moneda se queda sin error y deja volver a intentar", async () => {
    montar("/puesta-en-marcha?paso=empresa&parte=2")
    await elegirColombia()
    continuar()
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar" }))
    await screen.findByRole("button", { name: "Guardar y continuar" })
    expect(screen.queryByRole("alert")).toBeNull()
    expect(enviados("/config/general")).toEqual([])
    expect(enviados("/puesta-en-marcha/empresa")).toEqual([])
  })

  it("«Otro país» incompleto dice qué falta y enfoca el primer campo", async () => {
    montar("/puesta-en-marcha?paso=empresa&parte=2")
    const select = await screen.findByRole("combobox", { name: "País" })
    fireEvent.pointerDown(select, { button: 0, ctrlKey: false, pointerType: "mouse" })
    fireEvent.click(await screen.findByRole("option", { name: "Otro país" }))
    // El selector devuelve el foco a su botón al cerrarse.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "País" })))
    continuar()
    expect((await screen.findByRole("alert")).textContent).toMatch(/^Falta completar: el nombre del país/)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Nombre del país")))
    expect(screen.getAllByText(/Falta completar/)).toHaveLength(1)
  })

  it("con Contífico encendido lo explica una sola vez y lleva el foco ahí", async () => {
    config = { ...config, modulo_contifico: true }
    montar("/puesta-en-marcha?paso=empresa&parte=2")
    await elegirColombia()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "País" })))
    continuar()
    await waitFor(() => expect(document.activeElement?.textContent).toMatch(/Apaga Contífico antes de cambiar de país/))
    expect(screen.getAllByText(/Apaga Contífico/)).toHaveLength(1)
    expect(enviados("/config/general")).toEqual([])
  })

  it("si no cargaron los datos del país, dice qué hacer", async () => {
    const normal = apiFetch.getMockImplementation()!
    apiFetch.mockImplementation((path: string, init?: RequestInit) =>
      path === "/config/paises" ? Promise.reject(new Error("x")) : normal(path, init),
    )
    montar("/puesta-en-marcha?paso=empresa&parte=2")
    await screen.findByRole("button", { name: "Reintentar" })
    continuar()
    expect((await screen.findByRole("alert")).textContent).toBe(
      "No tenemos los datos de tu país. Si ves «Reintentar», púlsalo; si no, espera un momento.",
    )
  })

  it("ese error se borra solo cuando llegan los datos", async () => {
    let falla = true
    const normal = apiFetch.getMockImplementation()!
    apiFetch.mockImplementation((path: string, init?: RequestInit) =>
      path === "/config/paises" && falla ? Promise.reject(new Error("x")) : normal(path, init),
    )
    montar("/puesta-en-marcha?paso=empresa&parte=2")
    await screen.findByRole("button", { name: "Reintentar" })
    continuar()
    await screen.findByRole("alert")
    falla = false
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
    await screen.findByRole("combobox", { name: "País" })
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull())
  })

  it("fuera de Ecuador dice que la tasa no cambia sola y lleva a «Tus precios»", async () => {
    montar("/puesta-en-marcha?paso=empresa&parte=2")
    await screen.findByRole("combobox", { name: "País" })
    expect(screen.queryByText(/no cambia sola/)).toBeNull()
    await elegirColombia()
    expect((await screen.findByText(/no cambia sola/)).textContent).toBe(
      "La tasa de IVA no cambia sola: se revisa en Tus precios.",
    )
    expect(screen.getByRole("link", { name: "Tus precios" }).getAttribute("href")).toBe("/puesta-en-marcha?paso=precios")
    expect(screen.queryByRole("link", { name: "Márgenes e impuestos" })).toBeNull()
  })

  it("la nota sigue ahí cuando el país ya está guardado", async () => {
    config = { ...config, pais: "CO", pais_nombre: "Colombia", moneda: "COP" }
    montar("/puesta-en-marcha?paso=empresa&parte=2")
    expect(await screen.findByText(/no cambia sola/)).toBeTruthy()
  })

  it("«Contacto» es un subtítulo del paso", async () => {
    montar("/puesta-en-marcha?paso=empresa")
    expect(await screen.findByRole("heading", { level: 3, name: "Contacto" })).toBeTruthy()
  })
})

describe("Tu marca", () => {
  it("muestra las secciones de Marca con la vista previa y guarda solo lo que cambió", async () => {
    conEstado({ uso: "listo", empresa: "listo" })
    montar("/puesta-en-marcha?paso=marca")
    await titulo("Tu marca")
    for (const nombre of ["Logo", "Colores", "Tipografía de los documentos", "Hoja membretada", "Vista previa de tus documentos"]) {
      expect(screen.getByRole("heading", { level: 3, name: nombre })).toBeTruthy()
    }
    expect(screen.queryByLabelText("Nombre de la empresa")).toBeNull()
    fireEvent.click(screen.getByRole("radio", { name: "Poppins" }))
    continuar()
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=modulos"))
    expect(enviados("/organizacion")).toEqual([{ documentos_tipografia: "poppins" }])
  })

  it("un color mal escrito se explica junto al campo, una sola vez, y no confirma", async () => {
    montar("/puesta-en-marcha?paso=marca")
    fireEvent.change(await screen.findByLabelText("Color primario"), { target: { value: "azul" } })
    continuar()
    expect(await screen.findAllByRole("alert")).toHaveLength(1)
    expect(document.activeElement).toBe(screen.getByLabelText("Color primario"))
    expect(enviados("/puesta-en-marcha/marca")).toEqual([])
  })

  it.each([
    ["la tipografía", "Poppins", "Tipografía de los documentos", "Esa tipografía no sirve."],
    ["la hoja", "Automática", "Hoja membretada", "Esa hoja no sirve."],
  ])("si el servidor rechaza %s, el error sale una vez y el foco va a su sección", async (_, opcion, seccion, mensaje) => {
    const normal = apiFetch.getMockImplementation()!
    apiFetch.mockImplementation((path: string, init?: RequestInit) =>
      path === "/organizacion" && init?.method === "PATCH"
        ? Promise.reject(new ApiError(422, mensaje))
        : normal(path, init),
    )
    montar("/puesta-en-marcha?paso=marca")
    fireEvent.click(await screen.findByRole("radio", { name: opcion }))
    continuar()
    expect((await screen.findAllByRole("alert")).map((a) => a.textContent)).toEqual([mensaje])
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: seccion }))
    expect(enviados("/puesta-en-marcha/marca")).toEqual([])
  })

  it.each([
    ["ya se ve la otra pantalla", false],
    ["la dirección cambió pero la pantalla todavía no", true],
  ])("si se va mientras guarda y el servidor rechaza la tipografía cuando %s, sale como aviso", async (_, enElHueco) => {
    const aviso = vi.spyOn(toast, "error")
    let rechazar!: () => void
    const normal = apiFetch.getMockImplementation()!
    apiFetch.mockImplementation((path: string, init?: RequestInit) =>
      path === "/organizacion" && init?.method === "PATCH"
        ? new Promise((_, reject) => (rechazar = () => reject(new ApiError(422, "Esa tipografía no sirve."))))
        : normal(path, init),
    )
    montar("/puesta-en-marcha?paso=marca")
    fireEvent.click(await screen.findByRole("radio", { name: "Poppins" }))
    continuar()
    await waitFor(() => expect(rechazar).toBeTruthy())
    window.history.pushState(null, "", "/puesta-en-marcha?paso=modulos")
    if (enElHueco) {
      await act(async () => rechazar())
    }
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"))
    })
    await titulo("Qué usas")
    await act(async () => rechazar())
    await waitFor(() => expect(aviso).toHaveBeenCalledWith("Tu marca: Esa tipografía no sirve."))
  })

  it("«Continuar» cuando la dirección ya salió del asistente no hace nada ni trae de vuelta", async () => {
    conEstado({ uso: "listo", empresa: "listo" })
    montar("/puesta-en-marcha?paso=marca")
    await titulo("Tu marca")
    let responder = () => {}
    const normal = apiFetch.getMockImplementation()!
    apiFetch.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path === "/puesta-en-marcha/marca") await new Promise<void>((resolve) => (responder = resolve))
      return normal(path, init)
    })
    window.history.pushState(null, "", "/")
    continuar()
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"))
    })
    await waitFor(() => expect(screen.queryByRole("heading", { level: 2, name: "Tu marca" })).toBeNull())
    await act(async () => responder())
    expect(url()).toBe("/")
    expect(enviados("/puesta-en-marcha/marca")).toEqual([])
  })

  it("si vuelve con Atrás antes de que se pinte la pantalla siguiente, el botón se libera", async () => {
    conEstado({ uso: "listo", empresa: "listo" })
    montar("/puesta-en-marcha?paso=marca")
    await titulo("Tu marca")
    const cambiar = window.history.pushState.bind(window.history)
    const empujar = vi.spyOn(window.history, "pushState").mockImplementation((...args) => {
      cambiar(...args)
      queueMicrotask(() => {
        window.history.replaceState(null, "", "/puesta-en-marcha?paso=marca")
        window.dispatchEvent(new PopStateEvent("popstate"))
      })
    })
    continuar()
    await waitFor(() => expect(empujar).toHaveBeenCalledTimes(1))
    empujar.mockRestore()
    await waitFor(() => expect(screen.getByRole("button", { name: /^(Guardar y continuar|Continuar)$/ })).toBeTruthy())
    expect(url()).toBe("/puesta-en-marcha?paso=marca")
    continuar()
    await titulo("Qué usas")
  })

  it("todo es opcional: sin cambios solo confirma", async () => {
    conEstado({ uso: "listo", empresa: "listo" })
    montar("/puesta-en-marcha?paso=marca")
    await titulo("Tu marca")
    continuar()
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=modulos"))
    expect(enviados("/organizacion")).toEqual([])
  })
})

describe("Qué usas", () => {
  const PROVEEDORES = /¿Compras a otros lo que vendes o subcontratas parte del trabajo\?/
  const LINKEDIN = /LinkedIn/
  const PERSONAS = /¿Le vendes a personas, sin una empresa de por medio\?/
  const TV = /pantalla/
  const CONTIFICO = /Contífico/
  const PROPUESTO = "Te marcamos esto por lo que nos contaste. Cambia lo que quieras."

  async function abrir() {
    montar("/puesta-en-marcha?paso=modulos")
    await screen.findByRole("switch", { name: PROVEEDORES })
  }

  it("llega marcado con la propuesta y no envía nada hasta continuar; todo va en un solo PATCH", async () => {
    conEstado({ uso: "listo", empresa: "listo", marca: "listo" }, RESPUESTAS)
    await abrir()
    expect(screen.getByText(PROPUESTO)).toBeTruthy()
    expect([PROVEEDORES, LINKEDIN, PERSONAS, TV].map(encendido)).toEqual(["true", "true", "true", "false"])
    expect(enviados("/config/general")).toEqual([])
    expect(leerSnapshotModulos().modulos.proveedores).toBe(false)
    fireEvent.click(interruptor(LINKEDIN))
    continuar()
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=servicios"))
    expect(enviados("/config/general")).toEqual([{ modulo_proveedores: true, vende_a_personas: true }])
    expect(leerSnapshotModulos().modulos).toMatchObject({ proveedores: true, linkedin: false })
    expect(leerVendeAPersonas()).toBe(true)
  })

  it("ya confirmado muestra lo guardado aunque cambien las respuestas", async () => {
    config = { ...config, modulo_tv: true }
    conEstado({ uso: "listo", modulos: "listo" }, RESPUESTAS)
    await abrir()
    expect(screen.queryByText(PROPUESTO)).toBeNull()
    expect([PROVEEDORES, LINKEDIN, PERSONAS, TV].map(encendido)).toEqual(["false", "false", "false", "true"])
  })

  it("la propuesta no apaga lo que ya estaba encendido", async () => {
    config = { ...config, modulo_tv: true }
    conEstado({ uso: "listo" }, RESPUESTAS)
    await abrir()
    expect(encendido(TV)).toBe("true")
  })

  it("sin respuestas no dice que propone", async () => {
    await abrir()
    expect(screen.queryByText(PROPUESTO)).toBeNull()
    expect(encendido(PROVEEDORES)).toBe("false")
  })

  it("en Colombia no se ofrece Contífico; en Ecuador sí, y medios solo con él", async () => {
    await abrir()
    const medios = /publicidad para tus clientes/
    expect(screen.queryByRole("switch", { name: medios })).toBeNull()
    fireEvent.click(interruptor(CONTIFICO))
    expect(interruptor(medios)).toBeTruthy()
  })

  it("en Colombia no se ofrece Contífico", async () => {
    config = { ...config, pais: "CO", pais_nombre: "Colombia", moneda: "COP", zona_horaria: "America/Bogota" }
    await abrir()
    expect(screen.queryByRole("switch", { name: CONTIFICO })).toBeNull()
  })

  it("medios marcado y luego escondido al apagar Contífico no se envía", async () => {
    await abrir()
    fireEvent.click(interruptor(CONTIFICO))
    fireEvent.click(interruptor(/publicidad para tus clientes/))
    fireEvent.click(interruptor(CONTIFICO))
    fireEvent.click(interruptor(TV))
    continuar()
    await waitFor(() => expect(enviados("/config/general")).toEqual([{ modulo_tv: true }]))
  })

  it("si falla, los interruptores conservan lo elegido y no se enciende nada", async () => {
    conEstado({ uso: "listo" }, RESPUESTAS)
    fallan.add("/config/general")
    await abrir()
    fireEvent.click(interruptor(TV))
    continuar()
    expect((await screen.findByRole("alert")).textContent).toBe("No se pudo guardar ahora.")
    expect([PROVEEDORES, TV].map(encendido)).toEqual(["true", "true"])
    expect(leerSnapshotModulos().modulos.tv).toBe(false)
    expect(leerVendeAPersonas()).toBe(false)
    expect(enviados("/puesta-en-marcha/modulos")).toEqual([])
  })

  it("si no se pudo leer la configuración, deja reintentar y no ofrece guardar", async () => {
    const normal = apiFetch.getMockImplementation()!
    let falla = true
    apiFetch.mockImplementation((path: string, init?: RequestInit) =>
      path === "/config/general" && falla ? Promise.reject(new Error("x")) : normal(path, init),
    )
    montar("/puesta-en-marcha?paso=modulos")
    const reintentar = await screen.findByRole("button", { name: "Reintentar" })
    expect(within(document.body).queryByRole("button", { name: "Guardar y continuar" })).toBeNull()
    falla = false
    fireEvent.click(reintentar)
    expect(await screen.findByRole("switch", { name: PROVEEDORES })).toBeTruthy()
  })
})
