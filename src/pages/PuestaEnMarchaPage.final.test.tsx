import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { BrowserRouter } from "react-router-dom"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { AppRoutes } from "@/App"
import { ThemeProvider } from "@/components/theme-provider"
import { calcularLineaConProveedor, calcularLineaSinProveedor } from "@/lib/calculo-cotizacion"
import { reiniciarPuestaEnMarcha } from "@/lib/puesta-en-marcha-store"
import { formatMoney, regionalDesde } from "@/lib/regional"
import { useAuthStore } from "@/store/auth-store"
import { estadoPuesta, todoListo } from "@/test/puesta-en-marcha"
import { PRUEBA_CHILE, PRUEBA_COLOMBIA, PRUEBA_PERU, sinRegional } from "@/test/regional"
import { CLAVES_PASO, type EstadoPaso, type EstadoPuestaEnMarcha } from "@/types/puesta-en-marcha"
import type { Perfil } from "@/types/perfil"

const apiFetch = vi.hoisted(() => vi.fn())
const apiFetchBlob = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiFetch,
  apiFetchBlob,
}))

type Fila = Record<string, unknown>

/** Lo que tarda cada respuesta: ninguna prueba debe contar con que sea instantánea. */
const DEMORA_MS = 3
const RECOMENDADOS = "/puesta-en-marcha/recomendados"

let puesta: EstadoPuestaEnMarcha
let servicios: Fila[]
let config: Fila
let recomendados: Fila[]
/** Rutas que fallan hasta que la prueba las quite. */
let fallan: Set<string>
/** Rutas que nunca responden. */
let colgadas: Set<string>

const servicio = (cambios: Fila = {}): Fila => ({
  id: "s1", nombre: "Página web", estado: "activo", modelo_cobro: "fee_fijo", precio_base_cliente: 800, config_fee: null,
  margen_default_pct: null, comision_sugerida_min_pct: null, unidad: null, unidad_plural: null, ...cambios,
})
const con = (estados: Partial<Record<(typeof CLAVES_PASO)[number], EstadoPaso>>) =>
  estadoPuesta({ ...Object.fromEntries(CLAVES_PASO.map((clave) => [clave, "listo" as const])), ...estados })

const main = () => document.querySelector("main")!
const texto = () => (main().textContent ?? "").replace(/\u00a0/g, " ")
const url = () => window.location.pathname + window.location.search
const dinero = (valor: number) => formatMoney(valor, regionalDesde(config as never))
const pedidas = (ruta: string) => apiFetch.mock.calls.filter(([path]) => path === ruta).length
const ejemplo = () => screen.findByRole("region", { name: "Así se arma una cotización tuya" })
/** Las filas del cálculo: nombre y monto. */
async function filas() {
  const zona = await ejemplo()
  await waitFor(() => expect(zona.querySelector("dl")).toBeTruthy())
  return Array.from(zona.querySelectorAll("dl > div")).map((fila) => [
    fila.querySelector("dt")!.textContent!.replace(/\u00a0/g, " "),
    fila.querySelector("dd")!.textContent,
  ])
}

function montar(ruta = "/puesta-en-marcha") {
  window.history.replaceState(null, "", ruta)
  useAuthStore.setState({
    session: { user: { id: "p1" } } as never,
    user: { id: "p1" } as never,
    perfil: { id: "p1", nombre_completo: "Ana", equipo: "administrativo", rol_ventas: null, activo: true, organizacion_id: "org-1", email: "a@x.com" } as Perfil,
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
/** Como un clic de verdad: el botón se queda con el foco. */
function pulsar(boton: HTMLElement) {
  boton.focus()
  fireEvent.click(boton)
}
const terminaste = () => screen.findByRole("heading", { level: 2, name: "Terminaste la puesta en marcha" })

beforeAll(() => {
  Element.prototype.scrollIntoView ??= () => {}
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})

beforeEach(() => {
  vi.resetAllMocks()
  sinRegional()
  reiniciarPuestaEnMarcha()
  puesta = todoListo()
  servicios = [servicio({ id: "s0", nombre: "Viejo", estado: "archivado" }), servicio()]
  config = {
    pais: "EC", moneda: "USD", nombre_impuesto: "IVA", tasa_impuesto_pct: 15, margen_agencia_default_pct: 30,
    comision_agencia_default_min_pct: 0, modulo_proveedores: true, modulo_contifico: false,
  }
  recomendados = [
    { clave: "google_calendar", hecho: true },
    { clave: "formulario_web", hecho: false },
    { clave: "tipos_documento", hecho: null },
  ]
  fallan = new Set()
  colgadas = new Set()
  apiFetch.mockImplementation(async (ruta: string) => {
    await new Promise((resolve) => setTimeout(resolve, DEMORA_MS))
    if (colgadas.has(ruta)) return new Promise(() => {})
    if (fallan.has(ruta)) throw new TypeError("Failed to fetch")
    if (ruta === "/puesta-en-marcha") return puesta
    if (ruta === RECOMENDADOS) return recomendados
    if (ruta === "/servicios") return servicios
    if (ruta === "/config/general") return config
    return []
  })
})

describe("final: pasos", () => {
  it("con pasos para después no dice que terminó: los nombra, lleva a cada uno y toma el foco", async () => {
    puesta = con({ marca: "despues", meta: "despues" })
    montar()
    const titulo = await screen.findByRole("heading", { level: 2, name: "Te faltan 2 pasos" })
    await waitFor(() => expect(document.activeElement).toBe(titulo))
    expect(url()).toBe("/puesta-en-marcha")
    expect(texto()).not.toContain("Terminaste")
    const lista = within(screen.getByRole("list", { name: "Te faltan 2 pasos" }))
    expect(lista.getAllByRole("link").map((e) => [e.textContent, e.getAttribute("href")])).toEqual([
      ["Tu marca", "/puesta-en-marcha?paso=marca"],
      ["Tu meta", "/puesta-en-marcha?paso=meta"],
    ])
  })

  it("con uno solo lo dice en singular", async () => {
    puesta = con({ meta: "despues" })
    montar()
    expect(await screen.findByRole("heading", { level: 2, name: "Te falta un paso" })).toBeTruthy()
  })

  it("mientras haya uno pendiente, sin paso en la dirección abre ese", async () => {
    puesta = con({ marca: "despues", meta: "pendiente" })
    montar()
    await waitFor(() => expect(url()).toBe("/puesta-en-marcha?paso=meta"))
  })
})

describe("final: cotización de ejemplo", () => {
  it("con Proveedores va de un costo inventado al total, con los mismos números que una cotización", async () => {
    montar()
    const calculo = calcularLineaConProveedor(100, 30, 0, 15)
    expect(await filas()).toEqual([
      ["Costo inventado", dinero(100)],
      ["Tu margen (30 %)", dinero(calculo.precio_venta_base - 100)],
      ["Precio sin IVA", dinero(calculo.subtotal_con_comision)],
      ["IVA (15 %)", dinero(calculo.total_linea - calculo.subtotal_con_comision)],
      ["Total para tu cliente", dinero(calculo.total_linea)],
    ])
    expect((await ejemplo()).textContent).toContain("Es un ejemplo: no se guarda")
    expect((await ejemplo()).textContent).toContain("Página web")
    expect(texto()).not.toContain("Viejo")
  })

  it("usa el margen y la comisión del servicio si los tiene", async () => {
    servicios = [servicio({ margen_default_pct: 50, comision_sugerida_min_pct: 13 })]
    montar()
    const calculo = calcularLineaConProveedor(100, 50, 13, 15)
    expect((await filas()).slice(1)).toEqual([
      ["Tu margen (50 %)", dinero(50)],
      ["Tu comisión (13 %)", dinero(calculo.subtotal_con_comision - calculo.precio_venta_base)],
      ["Precio sin IVA", dinero(calculo.subtotal_con_comision)],
      ["IVA (15 %)", dinero(calculo.total_linea - calculo.subtotal_con_comision)],
      ["Total para tu cliente", dinero(calculo.total_linea)],
    ])
  })

  it("sin Proveedores va del precio al total y no habla de costos", async () => {
    config.modulo_proveedores = false
    servicios = [
      servicio({ id: "s2", nombre: "Sin precio", precio_base_cliente: null }),
      servicio({ nombre: "Licencias", modelo_cobro: "por_unidad", unidad: "licencia", unidad_plural: "licencias" }),
    ]
    montar()
    const calculo = calcularLineaSinProveedor(800, 15)
    expect(await filas()).toEqual([
      ["Precio de 1 licencia, sin IVA", dinero(800)],
      ["IVA (15 %)", dinero(calculo.total_linea - 800)],
      ["Total para tu cliente", dinero(calculo.total_linea)],
    ])
    await screen.findByText("Google Calendar")
    expect(texto().toLowerCase()).not.toContain("costo")
    expect((await ejemplo()).textContent).toContain("Con tu servicio «Licencias».")
  })

  it("si el servicio no tiene precio usa uno inventado y lo dice", async () => {
    config.modulo_proveedores = false
    servicios = [servicio({ precio_base_cliente: null })]
    montar()
    expect((await filas())[0]).toEqual(["Precio inventado, sin IVA", dinero(100)])
    expect((await ejemplo()).textContent).toContain("«Página web» no tiene precio")
  })

  it.each([PRUEBA_COLOMBIA, PRUEBA_CHILE])("en una moneda sin decimales ($moneda) el monto inventado es mayor y las filas suman", async (pais) => {
    Object.assign(config, pais, { tasa_impuesto_pct: 19, comision_agencia_default_min_pct: 13 })
    montar()
    expect(await filas()).toEqual([
      ["Costo inventado", "$100.000"],
      ["Tu margen (30 %)", "$30.000"],
      ["Tu comisión (13 %)", "$16.900"],
      ["Precio sin IVA", "$146.900"],
      ["IVA (19 %)", "$27.911"],
      ["Total para tu cliente", "$174.811"],
    ])
    expect((await ejemplo()).textContent).toContain("te costara $100.000")
  })

  it("sin Proveedores, el precio inventado también es mayor en una moneda sin decimales", async () => {
    Object.assign(config, PRUEBA_COLOMBIA, { modulo_proveedores: false })
    servicios = [servicio({ precio_base_cliente: null })]
    montar()
    expect((await filas())[0]).toEqual(["Precio inventado, sin IVA", "$100.000"])
  })

  it("usa la moneda y el impuesto de la empresa", async () => {
    Object.assign(config, PRUEBA_PERU, { tasa_impuesto_pct: 18 })
    montar()
    expect(await filas()).toEqual([
      ["Costo inventado", "S/100.00"],
      ["Tu margen (30 %)", "S/30.00"],
      ["Precio sin IGV", "S/130.00"],
      ["IGV (18 %)", "S/23.40"],
      ["Total para tu cliente", "S/153.40"],
    ])
    expect((await ejemplo()).textContent).not.toContain("IVA")
  })

  it.each([
    [{}, "Precio de un mes, sin IVA"],
    [{ unidad: "licencia", unidad_plural: "licencias" }, "Precio de 1 licencia al mes, sin IVA"],
  ])("un servicio mensual dice que el precio es de un mes", async (cambios, nombre) => {
    config.modulo_proveedores = false
    servicios = [servicio({ modelo_cobro: "fee_recurrente", ...cambios })]
    montar()
    expect((await filas())[0]).toEqual([nombre, dinero(800)])
  })

  it("si el monto del servicio no es un número, cuenta como sin precio", async () => {
    config.modulo_proveedores = false
    servicios = [servicio({ modelo_cobro: "fee_recurrente", precio_base_cliente: null, config_fee: { monto: "a convenir" } })]
    montar()
    expect((await filas())[0]).toEqual(["Precio inventado, sin IVA", dinero(100)])
    expect((await ejemplo()).textContent).toContain("no tiene precio")
  })

  it("sin servicios activos lleva a «Qué vendes»", async () => {
    servicios = [servicio({ estado: "archivado" })]
    montar()
    const enlace = await within(await ejemplo()).findByRole("link", { name: "Qué vendes" })
    expect(enlace.getAttribute("href")).toBe("/puesta-en-marcha?paso=servicios")
  })

  it("verla no escribe nada", async () => {
    montar()
    await filas()
    await screen.findByText("Google Calendar")
    expect(apiFetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method)).toEqual([])
    expect(apiFetchBlob).not.toHaveBeenCalled()
  })

  it("si no se puede leer, lo explica y deja repetir sin tapar lo demás", async () => {
    fallan.add("/servicios")
    montar()
    await terminaste()
    const zona = await ejemplo()
    const repetir = await within(zona).findByRole("button", { name: "Reintentar" })
    expect(zona.textContent).toContain("No se pudo preparar el ejemplo")
    fallan.clear()
    pulsar(repetir)
    const titulo = within(zona).getByRole("heading", { name: "Así se arma una cotización tuya" })
    expect(document.activeElement).toBe(titulo)
    expect((await filas()).length).toBeGreaterThan(0)
    expect(document.activeElement).toBe(titulo)
  })
})

describe("recomendados", () => {
  const zona = () => screen.findByRole("region", { name: "También te recomendamos" })
  const fila = async (nombre: string) => (await within(await zona()).findByText(nombre)).closest("li")!

  it("dice para qué sirve cada uno, su estado y dónde se hace, sin contar para el avance", async () => {
    montar()
    expect((await fila("Google Calendar")).textContent).toContain("Listo")
    expect((await fila("Formulario web")).textContent).toContain("Pendiente")
    const dudoso = await fila("Tipos de documento")
    expect(dudoso.textContent).toContain("No pudimos comprobarlo")
    expect(dudoso.textContent).not.toMatch(/Listo|Pendiente/)
    expect(within(await zona()).getAllByRole("link").map((e) => e.getAttribute("href"))).toEqual([
      "/cuenta", "/configuracion/formulario-web", "/configuracion/tipos-documento",
    ])
    expect(texto()).toContain("Vas 10 de 10")
    expect((await zona()).textContent).toContain("No cuentan para tu avance")
  })

  it("lleva cada uno a su pantalla y no muestra uno que no conoce", async () => {
    recomendados = ["contifico", "medicion_meta", "formularios_meta", "ga4", "asistente_ia", "algo_nuevo"].map((clave) => ({ clave, hecho: false }))
    montar()
    await fila("Contífico")
    expect(within(await zona()).getAllByRole("link").map((e) => e.getAttribute("href"))).toEqual([
      "/facturas",
      "/configuracion/formulario-web?tab=medicion",
      "/configuracion/formulario-web?tab=medicion",
      "/configuracion/formulario-web?tab=medicion",
      "/cuenta",
    ])
    expect((await fila("Tu asistente de IA")).textContent).toContain("Pregunta por tus ventas desde Claude o ChatGPT.")
  })

  it("si fallan, el resto se ve igual, lo dice sin alarma y deja repetir", async () => {
    fallan.add(RECOMENDADOS)
    montar()
    await terminaste()
    await filas()
    const repetir = await within(await zona()).findByRole("button", { name: "Reintentar" })
    expect((await zona()).textContent).toContain("No afecta tu avance")
    expect(screen.queryByRole("alert")).toBeNull()
    fallan.clear()
    pulsar(repetir)
    const titulo = within(await zona()).getByRole("heading", { name: "También te recomendamos" })
    expect(document.activeElement).toBe(titulo)
    expect(await fila("Google Calendar")).toBeTruthy()
    expect(document.activeElement).toBe(titulo)
  })

  it("al reintentar dentro de un paso, el foco va al título que los despliega", async () => {
    fallan.add(RECOMENDADOS)
    puesta = con({ meta: "pendiente" })
    montar("/puesta-en-marcha?paso=meta")
    const resumen = await screen.findByText("También te recomendamos")
    fireEvent.click(resumen)
    pulsar(await screen.findByRole("button", { name: "Reintentar" }))
    expect(document.activeElement).toBe(resumen.closest("summary"))
  })

  it("si tardan, el resto se ve igual", async () => {
    colgadas.add(RECOMENDADOS)
    montar()
    await terminaste()
    await filas()
    expect((await zona()).textContent).toContain("Revisando")
  })

  it("en un paso están plegados y se piden al abrirlos", async () => {
    puesta = con({ meta: "pendiente" })
    montar("/puesta-en-marcha?paso=meta")
    await screen.findByRole("heading", { level: 2, name: "Tu meta" })
    const resumen = await screen.findByText("También te recomendamos")
    expect(pedidas(RECOMENDADOS)).toBe(0)
    fireEvent.click(resumen)
    expect(await screen.findByText("Google Calendar")).toBeTruthy()
    expect(pedidas(RECOMENDADOS)).toBe(1)
  })
})
