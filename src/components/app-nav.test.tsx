import { fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AppNav } from "@/components/app-nav"
import { ThemeProvider } from "@/components/theme-provider"
import type { ClaveModulo } from "@/lib/modulos"
import { reiniciarModulos } from "@/lib/modulos-store"
import { reiniciarPuestaEnMarcha } from "@/lib/puesta-en-marcha-store"
import { reiniciarReporte, useReporteProblema } from "@/lib/reporte-problema-store"
import { esperarConfiguracion } from "@/test/modulos"
import { estadoPuesta, puestaInactiva, todoListo } from "@/test/puesta-en-marcha"
import { useAuthStore } from "@/store/auth-store"
import type { Perfil } from "@/types/perfil"

const apiFetch = vi.hoisted(() => vi.fn())

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiFetch,
}))

const perfil = (equipo: Perfil["equipo"]) =>
  ({ id: "p1", equipo, nombre_completo: "Ana", email: "a@x.com", rol_ventas: null }) as Perfil

async function montar(config: Record<string, unknown>, equipo: Perfil["equipo"] = "administrativo") {
  apiFetch.mockImplementation((path: string) => Promise.resolve(path === "/config/general" ? config : []))
  await montarCon(equipo)
}

async function montarCon(equipo: Perfil["equipo"], rol_ventas: Perfil["rol_ventas"] = null) {
  useAuthStore.setState({ perfil: { ...perfil(equipo), rol_ventas } })
  render(
    <ThemeProvider defaultTheme="light" storageKey="test-theme">
      <MemoryRouter>
        <AppNav />
      </MemoryRouter>
    </ThemeProvider>,
  )
  await esperarConfiguracion()
  // Las secciones arrancan cerradas: se abren todas para ver sus enlaces.
  for (const boton of Array.from(document.querySelectorAll('button[aria-expanded="false"]'))) {
    fireEvent.click(boton)
  }
}

const enlace = (href: string) => document.querySelector(`a[href="${href}"]`)

const OPCIONALES: [ClaveModulo, string][] = [
  ["linkedin", "/prospeccion-linkedin"],
  ["contifico", "/facturas"],
  ["atribucion", "/atribucion"],
  ["seo", "/seo"],
  ["tv", "/tv"],
  ["salud", "/salud"],
  ["proveedores", "/proveedores"],
]

describe("AppNav y los módulos apagados", () => {
  beforeEach(() => {
    apiFetch.mockReset()
    reiniciarModulos()
  })

  it("sin campos de módulo en la configuración el menú completo queda como hoy", async () => {
    await montar({})
    for (const [, nombre] of OPCIONALES) {
      expect(enlace(nombre), nombre).not.toBeNull()
    }
    expect(screen.getByText("Salud del sistema")).toBeTruthy()
    expect(enlace("/auditoria")).not.toBeNull()
  })

  it.each(OPCIONALES)("con %s apagado desaparece el enlace %s y el resto sigue", async (clave, nombre) => {
    await montar({ [`modulo_${clave}`]: false })
    expect(enlace(nombre)).toBeNull()
    for (const [, otro] of OPCIONALES.filter(([c]) => c !== clave)) {
      expect(enlace(otro), otro).not.toBeNull()
    }
  })

  it("sin ningún módulo de herramientas no queda la sección vacía", async () => {
    await montar({ modulo_seo: false, modulo_atribucion: false, modulo_tv: false })
    expect(screen.queryByText("Herramientas")).toBeNull()
  })

  it("sin Salud del sistema, Auditoría sigue disponible para el administrativo", async () => {
    await montar({ modulo_salud: false })
    expect(enlace("/salud")).toBeNull()
    expect(enlace("/auditoria")).not.toBeNull()
  })

  it("marketing ve solo lo que está encendido", async () => {
    await montar({ modulo_seo: false }, "marketing")
    expect(enlace("/seo")).toBeNull()
    expect(enlace("/atribucion")).not.toBeNull()
  })

  it("el analista de proveedores pierde su enlace con el módulo apagado", async () => {
    await montar({ modulo_proveedores: false }, "proveedores")
    expect(enlace("/proveedores")).toBeNull()
  })
})

describe("AppNav y la puesta en marcha", () => {
  beforeEach(() => {
    apiFetch.mockReset()
    reiniciarModulos()
    reiniciarPuestaEnMarcha()
  })

  const enlaces = async (datos: unknown, equipo: Perfil["equipo"] = "administrativo") => {
    apiFetch.mockImplementation((path: string) =>
      Promise.resolve(path === "/puesta-en-marcha" ? datos : path === "/config/general" ? {} : []),
    )
    await montarCon(equipo)
    return Array.from(document.querySelectorAll('a[href="/puesta-en-marcha"]'))
  }

  it("mientras falte algo, está en el menú principal y en Configuración", async () => {
    expect(await enlaces(estadoPuesta({ uso: "listo" }))).toHaveLength(2)
  })

  it("completada, queda solo en Configuración", async () => {
    const quedan = await enlaces(todoListo())
    expect(quedan).toHaveLength(1)
    const configuracion = enlace("/configuracion")!
    expect(configuracion.compareDocumentPosition(quedan[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("una empresa que no la usa no ve nada", async () => {
    expect(await enlaces(puestaInactiva())).toHaveLength(0)
  })

  it("ventas no ve nada ni se pide el dato", async () => {
    expect(await enlaces(estadoPuesta(), "ventas")).toHaveLength(0)
    expect(apiFetch.mock.calls.some(([path]) => path === "/puesta-en-marcha")).toBe(false)
  })
})

describe("AppNav: algo no me funciona", () => {
  it.each(["marketing", "ventas", "proveedores"] as const)("lo ve %s y abre el aviso", async (equipo) => {
    reiniciarReporte()
    await montar({}, equipo)
    fireEvent.click(screen.getByRole("button", { name: "Algo no me funciona" }))
    expect(useReporteProblema.getState().abierto).toBe(true)
  })
})

const hrefs = () => Array.from(document.querySelectorAll("nav a")).map((a) => a.getAttribute("href"))

describe("AppNav: lo de todos los días va arriba", () => {
  beforeEach(() => {
    apiFetch.mockReset()
    reiniciarModulos()
  })

  it.each(["ventas", "administrativo"] as const)("%s lo ve arriba, sin grupo", async (equipo) => {
    await montar({}, equipo)
    const arriba = Array.from(document.querySelectorAll("nav > a")).slice(0, 4)
    expect(arriba.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Mi día", "/"],
      ["Ventas", "/pipeline"],
      ["Cotizaciones", "/cotizaciones"],
      ["Calendario", "/agenda/calendario"],
    ])
  })

  it.each([
    ["administrativo", null, true],
    ["ventas", "supervisor", true],
    ["ventas", "vendedor", false],
  ] as const)("«Equipo hoy» para %s %s: %s", async (equipo, rol_ventas, sale) => {
    apiFetch.mockImplementation((path: string) => Promise.resolve(path === "/config/general" ? {} : []))
    await montarCon(equipo, rol_ventas)
    const arriba = Array.from(document.querySelectorAll("nav > a")).slice(0, 5)
    expect(arriba[4]?.getAttribute("href") === "/equipo-hoy").toBe(sale)
    expect(enlace("/equipo-hoy") !== null).toBe(sale)
  })

  it("no desaparece ningún destino ni se repite", async () => {
    await montar({})
    const destinos = [
      "/", "/pipeline", "/cotizaciones", "/agenda/calendario", "/equipo-hoy", "/resumen", "/leads", "/prospeccion-linkedin",
      "/contactos", "/empresas", "/bandeja", "/cumpleanos", "/contratos", "/facturas", "/alertas",
      "/dashboard", "/embudo", "/proveedores", "/agenda/actividades", "/agenda/timeline",
      "/atribucion", "/seo", "/tv", "/salud", "/auditoria",
    ]
    for (const href of destinos) {
      expect(hrefs().filter((h) => h === href), href).toHaveLength(1)
    }
  })

  it.each(["marketing", "proveedores"] as const)("%s no gana accesos de ventas", async (equipo) => {
    await montar({}, equipo)
    expect(enlace("/pipeline")).toBeNull()
    expect(screen.queryByText("Mi día")).toBeNull()
  })
})
