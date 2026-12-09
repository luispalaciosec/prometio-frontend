// @vitest-environment node
import { JSDOM } from "jsdom"
import { describe, expect, it, vi } from "vitest"
import SCRIPT from "../../public/widget/prometio-form.js?raw"

/**
 * El widget embebible (public/widget/prometio-form.js) recuerda de qué anuncio vino la persona y lo manda al
 * backend. Cada prueba abre su PROPIA ventana (almacenamiento, cookies y custom elements aparte), como lo haría
 * una visita distinta a la web del cliente.
 */
const CLAVE = "prometio_atribucion_v1"
const DIA = 24 * 60 * 60 * 1000

interface Opciones {
  url: string
  referrer?: string
  almacen?: unknown
  cookie?: string
  almacenamientoRoto?: boolean
}

function abrir({ url, referrer, almacen, cookie, almacenamientoRoto }: Opciones) {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url, referrer, runScripts: "outside-only", pretendToBeVisual: true })
  const w = dom.window as unknown as Window & typeof globalThis & { eval: (c: string) => unknown }
  if (almacen !== undefined) w.localStorage.setItem(CLAVE, JSON.stringify(almacen))
  if (cookie) w.document.cookie = cookie
  if (almacenamientoRoto) {
    Object.defineProperty(w, "localStorage", { get: () => { throw new Error("bloqueado") } })
  }
  w.eval(SCRIPT)
  return w
}

const guardado = (w: Window) => JSON.parse(w.localStorage.getItem(CLAVE) ?? "{}")
const hace = (dias: number) => new Date(Date.now() - dias * DIA).toISOString()

describe("captura de atribución", () => {
  it("la primera visita con campaña queda como primer y último toque, sin parámetros en la página de entrada", () => {
    const w = abrir({ url: "https://geeks.test/inicio?utm_source=meta&utm_campaign=120&fbclid=FB1&correo=ana@x.com" })
    const { primero, ultimo } = guardado(w)
    expect(primero).toMatchObject({ utm_source: "meta", utm_campaign: "120", fbclid: "FB1", pagina_entrada: "https://geeks.test/inicio" })
    expect(ultimo).toEqual(primero)
    expect(JSON.stringify(guardado(w))).not.toContain("ana@x.com")
  })

  it("una campaña nueva cambia el último toque y NO pisa el primero", () => {
    const antes = { utm_source: "meta", utm_campaign: "120", pagina_entrada: "https://geeks.test/", ocurrido_en: hace(10) }
    const w = abrir({ url: "https://geeks.test/?utm_source=google&utm_campaign=999&gclid=G1", almacen: { primero: antes, ultimo: antes } })
    const { primero, ultimo } = guardado(w)
    expect(primero.utm_source).toBe("meta")
    expect(ultimo).toMatchObject({ utm_source: "google", gclid: "G1" })
  })

  it("un toque de hace más de 90 días ya no cuenta", () => {
    const viejo = { utm_source: "meta", ocurrido_en: hace(91) }
    const w = abrir({ url: "https://geeks.test/?utm_source=tiktok&ttclid=TT1", almacen: { primero: viejo, ultimo: viejo } })
    expect(guardado(w).primero.utm_source).toBe("tiktok")
  })

  it("una página sin parámetros ni referente externo no registra nada ni borra lo recordado", () => {
    const antes = { utm_source: "meta", ocurrido_en: hace(3) }
    const w = abrir({ url: "https://geeks.test/contacto", referrer: "https://geeks.test/inicio", almacen: { primero: antes, ultimo: antes } })
    expect(guardado(w).primero.utm_source).toBe("meta")
    expect(guardado(abrir({ url: "https://geeks.test/contacto" })).primero).toBeNull()
  })

  it("una visita desde un buscador cuenta como primer toque, pero no reemplaza a un anuncio como último", () => {
    const w = abrir({ url: "https://geeks.test/", referrer: "https://www.google.com/search?q=agencia&correo=a@b.c" })
    expect(guardado(w).primero.referente).toBe("https://www.google.com/search")
    const anuncio = { utm_source: "meta", ocurrido_en: hace(2) }
    const w2 = abrir({ url: "https://geeks.test/", referrer: "https://www.google.com/", almacen: { primero: anuncio, ultimo: anuncio } })
    expect(guardado(w2).ultimo.utm_source).toBe("meta")
  })

  it("si el navegador bloquea el almacenamiento, no se rompe", () => {
    expect(() => abrir({ url: "https://geeks.test/?utm_source=meta", almacenamientoRoto: true })).not.toThrow()
  })

  it("lo que haya en el almacenamiento se limpia: claves ajenas, valores enormes y fechas inválidas", () => {
    const sucio = {
      primero: { utm_source: "x".repeat(5000), nombre: "Ana", correo: "a@b.c", ocurrido_en: hace(1) },
      ultimo: { utm_source: "meta", ocurrido_en: "no-es-fecha" },
    }
    const { primero, ultimo } = guardado(abrir({ url: "https://geeks.test/", almacen: sucio }))
    expect(primero.utm_source).toHaveLength(500)
    expect(primero.nombre).toBeUndefined()
    expect(primero.correo).toBeUndefined()
    expect(ultimo).toBeNull()
  })
})

function conFormulario(opciones: Opciones, atributos = "") {
  const w = abrir(opciones)
  const envios: Record<string, unknown>[] = []
  const respuesta = (cuerpo: unknown) => ({ ok: true, status: 200, json: async () => cuerpo })
  ;(w as unknown as { fetch: unknown }).fetch = async (url: string, init?: { method?: string; body?: string }) => {
    if (init?.method === "POST") {
      envios.push(JSON.parse(init.body ?? "{}"))
      return respuesta({ ok: true, lead_creado: true })
    }
    if (String(url).endsWith("/marca")) return respuesta({})
    return respuesta([{ clave: "email_trabajo", tipo: "email", etiqueta: "Correo", requerido: false, orden: 1 }])
  }
  ;(w as unknown as { hcaptcha: unknown }).hcaptcha = { render: () => 1, getResponse: () => "token-de-prueba", reset: () => {}, remove: () => {} }
  w.document.body.innerHTML = `<prometio-formulario api="https://api.test/formulario" ${atributos}></prometio-formulario>`
  const host = w.document.querySelector("prometio-formulario") as HTMLElement
  return { w, host, envios }
}

async function formularioListo(host: HTMLElement) {
  await vi.waitFor(() => expect(host.shadowRoot?.querySelector("form")).toBeTruthy())
  return host.shadowRoot!.querySelector("form") as HTMLFormElement
}

async function enviar(w: Window, form: HTMLFormElement, envios: unknown[], marcarConsentimiento = false) {
  ;(form.elements.namedItem("nombre_completo") as HTMLInputElement).value = "Ana Prueba"
  if (marcarConsentimiento) (form.elements.namedItem("consentimiento_marketing") as HTMLInputElement).checked = true
  form.dispatchEvent(new (w as unknown as { Event: typeof Event }).Event("submit", { cancelable: true, bubbles: true }))
  await vi.waitFor(() => expect(envios).toHaveLength(1))
  return envios[0] as Record<string, unknown>
}

describe("envío del formulario", () => {
  const anuncio = { utm_source: "meta", utm_campaign: "120", fbclid: "FB1", pagina_entrada: "https://geeks.test/", ocurrido_en: hace(5) }

  it("manda el último toque arriba y el primero aparte, aunque la página del formulario no traiga parámetros", async () => {
    const reciente = { utm_source: "google", gclid: "G1", ocurrido_en: hace(1) }
    const { w, host, envios } = conFormulario({ url: "https://geeks.test/contacto", almacen: { primero: anuncio, ultimo: reciente }, cookie: "_fbp=fb.1.123.456" })
    const cuerpo = await enviar(w, await formularioListo(host), envios)
    expect(cuerpo).toMatchObject({ utm_source: "google", gclid: "G1", fbp: "fb.1.123.456" })
    expect(cuerpo.primer_toque).toMatchObject({ utm_source: "meta", utm_campaign: "120", fbclid: "FB1", pagina_entrada: "https://geeks.test/" })
    expect(cuerpo.nombre_completo).toBe("Ana Prueba")
  })

  it("arma _fbc con el formato de Meta si hay clic de Meta y la cookie no existe", async () => {
    const { w, host, envios } = conFormulario({ url: "https://geeks.test/contacto", almacen: { primero: anuncio, ultimo: anuncio } })
    const cuerpo = await enviar(w, await formularioListo(host), envios)
    expect(cuerpo.fbc).toBe(`fb.1.${Date.parse(anuncio.ocurrido_en)}.FB1`)
  })

  it("sin ninguna atribución no manda campos de seguimiento", async () => {
    const { w, host, envios } = conFormulario({ url: "https://geeks.test/contacto" })
    const cuerpo = await enviar(w, await formularioListo(host), envios)
    for (const clave of ["utm_source", "primer_toque", "fbc", "fbp", "gclid", "pagina_entrada"]) expect(cuerpo).not.toHaveProperty(clave)
  })

  it("el consentimiento va solo si marcó la casilla", async () => {
    const a = conFormulario({ url: "https://geeks.test/" })
    expect(await enviar(a.w, await formularioListo(a.host), a.envios)).not.toHaveProperty("consentimiento_marketing")
    const b = conFormulario({ url: "https://geeks.test/" })
    expect((await enviar(b.w, await formularioListo(b.host), b.envios, true)).consentimiento_marketing).toBe(true)
  })
})

describe("casilla de consentimiento", () => {
  it("es nativa, no obligatoria, viene sin marcar y su etiqueta está asociada", async () => {
    const { host } = conFormulario({ url: "https://geeks.test/" })
    const form = await formularioListo(host)
    const casilla = form.querySelector("#pf-consentimiento") as HTMLInputElement
    expect(casilla.type).toBe("checkbox")
    expect(casilla.checked).toBe(false)
    expect(casilla.required).toBe(false)
    expect(form.querySelector('label[for="pf-consentimiento"]')?.textContent).toContain("Acepto recibir comunicaciones comerciales.")
  })

  it("acepta texto propio y un enlace a la política solo si es https; se puede ocultar", async () => {
    const ok = conFormulario({ url: "https://geeks.test/" }, 'texto-consentimiento="Quiero recibir novedades." politica-url="https://geeks.test/privacidad"')
    const form = await formularioListo(ok.host)
    expect(form.querySelector(".consent")?.textContent).toContain("Quiero recibir novedades.")
    const enlace = form.querySelector(".consent a") as HTMLAnchorElement
    expect(enlace.href).toBe("https://geeks.test/privacidad")
    expect(enlace.rel).toContain("noopener")

    const malo = conFormulario({ url: "https://geeks.test/" }, 'politica-url="javascript:alert(1)"')
    expect((await formularioListo(malo.host)).querySelector(".consent a")).toBeNull()

    const oculto = conFormulario({ url: "https://geeks.test/" }, "sin-consentimiento")
    expect((await formularioListo(oculto.host)).querySelector("#pf-consentimiento")).toBeNull()
  })

  it("el texto propio no puede inyectar HTML", async () => {
    const { host } = conFormulario({ url: "https://geeks.test/" }, `texto-consentimiento="<img src=x onerror=alert(1)>"`)
    const form = await formularioListo(host)
    expect(form.querySelector(".consent img")).toBeNull()
  })
})
