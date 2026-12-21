import { render, screen, waitFor, fireEvent } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { HomePage } from "@/pages/HomePage"
import { InicioMarketingPage } from "@/pages/InicioMarketingPage"
import { apagarModulos, sinConfigurarModulos } from "@/test/modulos"
import { useAuthStore } from "@/store/auth-store"
import type { Perfil } from "@/types/perfil"

const apiFetch = vi.hoisted(() => vi.fn())

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiFetch,
}))

const perfil = (equipo: Perfil["equipo"]) =>
  ({ id: "p1", equipo, nombre_completo: "Ana", email: "a@x.com" }) as Perfil

const medicionOk = [
  { plataforma: "meta", configurada: true, ultimo_evento: { fecha: new Date(Date.now() - 3_600_000).toISOString(), exito: true, mensaje_error: null }, fallos_7d: 0 },
  { plataforma: "ga4", configurada: false, ultimo_evento: null, fallos_7d: 0 },
]
const datos = {
  leads_7d: 4,
  leads_30d: 12,
  por_origen: [{ nombre: "meta", leads: 8 }, { nombre: "sin_atribucion", leads: 4 }],
  por_campana: [{ nombre: "black-friday", leads: 6 }],
  medicion: medicionOk,
}

function montar(equipo: Perfil["equipo"] = "marketing") {
  useAuthStore.setState({ perfil: perfil(equipo) })
  return render(
    <MemoryRouter>
      <InicioMarketingPage />
    </MemoryRouter>,
  )
}

describe("InicioMarketingPage", () => {
  beforeEach(() => {
    apiFetch.mockReset()
    apiFetch.mockResolvedValue(datos)
    sinConfigurarModulos()
  })

  it("muestra leads, orígenes con nombre legible y campañas", async () => {
    montar()
    expect(await screen.findByText("12")).toBeTruthy()
    expect(screen.getByText("Meta")).toBeTruthy()
    expect(screen.getByText("Directo / sin origen")).toBeTruthy()
    expect(screen.getByText("black-friday")).toBeTruthy()
    expect(apiFetch).toHaveBeenCalledWith("/atribucion/inicio-marketing")
  })

  it("sin leads en 30 días muestra el estado vacío", async () => {
    apiFetch.mockResolvedValue({ ...datos, leads_7d: 0, leads_30d: 0, por_origen: [], por_campana: [] })
    montar()
    expect(await screen.findByText(/Todavía no entran leads/)).toBeTruthy()
  })

  it("medición sin configurar y con último evento", async () => {
    montar()
    expect(await screen.findByText("Sin configurar")).toBeTruthy()
    expect(screen.getByText(/Último evento hace 1 hora: enviado/)).toBeTruthy()
  })

  it("con fallos avisa a marketing sin enlace; el administrativo recibe el enlace", async () => {
    const conFallos = {
      ...datos,
      medicion: [{ ...medicionOk[0], fallos_7d: 3 }, medicionOk[1]],
    }
    apiFetch.mockResolvedValue(conFallos)
    const { unmount } = montar("marketing")
    expect(await screen.findByText(/3 fallos en 7 días/)).toBeTruthy()
    expect(screen.getByText(/Avísale a un administrativo/)).toBeTruthy()
    expect(screen.queryByText("Formulario web")).toBeNull()
    unmount()

    montar("administrativo")
    const enlace = await screen.findByRole("link", { name: /Revisar en Configuración/ })
    expect(enlace.getAttribute("href")).toBe("/configuracion/formulario-web?tab=medicion")
    expect(screen.getByText("Formulario web")).toBeTruthy()
  })

  it("error de carga ofrece reintentar", async () => {
    // Solo falla el primer pedido de este inicio; la lectura de módulos (otra ruta) no se toca.
    let fallado = false
    apiFetch.mockImplementation((path: string) => {
      if (path === "/atribucion/inicio-marketing" && !fallado) {
        fallado = true
        return Promise.reject(new Error("x"))
      }
      return Promise.resolve(datos)
    })
    montar()
    fireEvent.click(await screen.findByRole("button", { name: "Reintentar" }))
    expect(await screen.findByText("12")).toBeTruthy()
  })
})

describe("InicioMarketingPage con módulos apagados", () => {
  beforeEach(() => {
    apiFetch.mockReset()
    apiFetch.mockResolvedValue(datos)
  })

  const llamadasA = (ruta: string) => apiFetch.mock.calls.filter(([path]) => path === ruta)

  it("sin módulos apagados muestra los accesos de siempre y la medición", async () => {
    sinConfigurarModulos()
    montar("administrativo")
    expect(await screen.findByText("Medición")).toBeTruthy()
    expect(screen.getByRole("link", { name: /SEO/ })).toBeTruthy()
    expect(screen.getByRole("link", { name: /Atribución y públicos/ })).toBeTruthy()
    expect(screen.getByRole("link", { name: /Formulario web/ })).toBeTruthy()
  })

  it("sin Atribución no pide los leads y deja los accesos que siguen encendidos", async () => {
    apagarModulos("atribucion")
    montar("administrativo")
    expect(await screen.findByRole("link", { name: /SEO/ })).toBeTruthy()
    expect(screen.queryByRole("link", { name: /Atribución y públicos/ })).toBeNull()
    expect(screen.getByRole("link", { name: /Formulario web/ })).toBeTruthy()
    expect(llamadasA("/atribucion/inicio-marketing")).toHaveLength(0)
    expect(screen.queryByText("Leads")).toBeNull()
  })

  it("sin SEO no ofrece el acceso a SEO", async () => {
    apagarModulos("seo")
    montar("marketing")
    expect(await screen.findByText("12")).toBeTruthy()
    expect(screen.queryByRole("link", { name: /SEO/ })).toBeNull()
    expect(screen.getByRole("link", { name: /Atribución y públicos/ })).toBeTruthy()
  })

  it("sin Medición de anuncios no muestra el estado de Meta ni de Google Analytics", async () => {
    apagarModulos("medicion_ads")
    montar("administrativo")
    expect(await screen.findByText("12")).toBeTruthy()
    expect(screen.queryByText("Medición")).toBeNull()
    expect(screen.queryByText("Google Analytics 4")).toBeNull()
  })

  it("con todo apagado el administrativo conserva el formulario web", async () => {
    apagarModulos("seo", "atribucion", "medicion_ads")
    montar("administrativo")
    expect(await screen.findByRole("link", { name: /Formulario web/ })).toBeTruthy()
    expect(llamadasA("/atribucion/inicio-marketing")).toHaveLength(0)
  })

  it("con todo apagado marketing ve un aviso y no una pantalla vacía", async () => {
    apagarModulos("seo", "atribucion", "medicion_ads")
    montar("marketing")
    expect(await screen.findByText(/no tiene herramientas de marketing activas/i)).toBeTruthy()
  })
})

describe("HomePage", () => {
  beforeEach(() => {
    apiFetch.mockReset()
    apiFetch.mockResolvedValue(datos)
  })

  it("marketing ve el inicio de marketing", async () => {
    useAuthStore.setState({ perfil: perfil("marketing") })
    render(<MemoryRouter><HomePage /></MemoryRouter>)
    expect(await screen.findByText("Inicio de marketing")).toBeTruthy()
  })

  it("sin perfil conserva el marcador", async () => {
    useAuthStore.setState({ perfil: null })
    render(<MemoryRouter><HomePage /></MemoryRouter>)
    await waitFor(() => expect(screen.getByText("Sesión iniciada")).toBeTruthy())
  })
})
