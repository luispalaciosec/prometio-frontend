import { act, fireEvent, render, screen, within } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { AppShell } from "@/components/app-shell"
import { ThemeProvider } from "@/components/theme-provider"
import { borrarBorradores, guardarBorrador } from "@/lib/borrador-nota"
import { reiniciarModulos } from "@/lib/modulos-store"
import { esperarConfiguracion } from "@/test/modulos"
import { useAuthStore } from "@/store/auth-store"
import type { Perfil } from "@/types/perfil"
import css from "./barra-celular.css?raw"

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiFetch: vi.fn((path: string) => Promise.resolve(path === "/config/general" ? {} : [])),
}))

const estilos = document.createElement("style")
estilos.textContent = css

async function montar(equipo: Perfil["equipo"], pagina = <p>página</p>, ruta = "/pipeline") {
  useAuthStore.setState({
    perfil: { id: "p1", equipo, nombre_completo: "Ana", email: "a@x.com", rol_ventas: null } as Perfil,
  })
  render(
    <ThemeProvider defaultTheme="light" storageKey="test-theme">
      <MemoryRouter initialEntries={[ruta]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="*" element={pagina} />
          </Route>
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  )
  await esperarConfiguracion()
}

const barra = () => screen.queryByRole("navigation", { name: "Accesos rápidos" })
const nodoBarra = () => document.querySelector("[data-barra-celular]")!

describe("La barra del celular", () => {
  beforeEach(() => {
    reiniciarModulos()
    document.head.append(estilos)
  })
  afterEach(() => {
    estilos.remove()
    vi.unstubAllGlobals()
  })

  it.each(["ventas", "administrativo"] as const)("ofrece a %s los cuatro destinos y «Más»", async (equipo) => {
    await montar(equipo)
    const enlaces = within(barra()!).getAllByRole("link")
    expect(enlaces.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Mi día", "/"],
      ["Ventas", "/pipeline"],
      ["Cotizar", "/cotizaciones"],
      ["Calendario", "/agenda/calendario"],
    ])
    expect(within(barra()!).getByRole("button", { name: "Más" })).toBeTruthy()
  })

  it("una nota sin guardar se ofrece en cualquier pantalla, en el flujo y antes de la página", async () => {
    guardarBorrador("p1", "a1", "Pidió precios.", "Luz Prueba")
    await montar("ventas", <p>página</p>, "/cotizaciones/c1")
    const aviso = screen.getByRole("region", { name: "Nota sin guardar" })
    expect(aviso.textContent).toContain("Tienes una nota sin guardar de Luz Prueba")
    expect(aviso.nextElementSibling).toBe(screen.getByRole("main"))
    expect(aviso.className).not.toMatch(/fixed|absolute|sticky/)
    borrarBorradores()
  })

  it.each([
    ["/", "Mi día"],
    ["/pipeline/o1", "Ventas"],
    ["/cotizaciones/c1", "Cotizar"],
    ["/agenda/calendario", "Calendario"],
  ])("en %s marca solo «%s»", async (ruta, nombre) => {
    await montar("ventas", <p>página</p>, ruta)
    const actuales = within(barra()!)
      .getAllByRole("link")
      .filter((a) => a.getAttribute("aria-current") === "page")
    expect(actuales.map((a) => a.textContent)).toEqual([nombre])
  })

  it.each(["marketing", "proveedores"] as const)("no existe para %s", async (equipo) => {
    await montar(equipo)
    expect(barra()).toBeNull()
  })

  it("se oculta en una pantalla con barra fija propia", async () => {
    await montar("administrativo", <div data-barra-inferior>Guardar</div>)
    expect(getComputedStyle(nodoBarra()).display).toBe("none")
  })

  it("sin barra propia en la pantalla, se ve", async () => {
    await montar("administrativo")
    expect(getComputedStyle(nodoBarra()).display).not.toBe("none")
  })

  /** El teclado en pantalla encoge la vista visible, no la página. */
  function vista(altura: number, escala = 1) {
    const v = Object.assign(new EventTarget(), { height: altura, scale: escala })
    vi.stubGlobal("visualViewport", v)
    return (alto: number, zoom = 1) =>
      act(() => {
        Object.assign(v, { height: alto, scale: zoom })
        v.dispatchEvent(new Event("resize"))
      })
  }

  it("cede ante el teclado en pantalla y vuelve al cerrarlo", async () => {
    const cambiar = vista(window.innerHeight)
    await montar("ventas", <input aria-label="campo" />)
    screen.getByLabelText("campo").focus()
    expect(barra()).not.toBeNull()
    cambiar(window.innerHeight - 320)
    expect(barra()).toBeNull()
    // Android cierra el teclado y el campo sigue enfocado.
    cambiar(window.innerHeight)
    expect(barra()).not.toBeNull()
  })

  it("acercar con los dedos no es un teclado", async () => {
    const cambiar = vista(window.innerHeight)
    await montar("ventas")
    cambiar(window.innerHeight / 2, 2)
    expect(barra()).not.toBeNull()
  })

  it("con el menú abierto, el resto queda fuera de alcance y Tab no sale", async () => {
    await montar("ventas")
    fireEvent.click(screen.getByRole("button", { name: "Más" }))
    const menu = document.getElementById("menu-completo")!
    expect(document.querySelector("[data-contenido]")!.hasAttribute("inert")).toBe(true)
    expect(document.querySelector("header")!.hasAttribute("inert")).toBe(true)
    // La visibilidad solo se anima al cerrar: si no, al abrir no se puede enfocar nada dentro.
    expect(menu.className).not.toContain("visibility]")

    const dentro = Array.from(menu.querySelectorAll<HTMLElement>("a[href], button"))
    dentro.at(-1)!.focus()
    fireEvent.keyDown(window, { key: "Tab" })
    expect(document.activeElement).toBe(dentro[0])
    fireEvent.keyDown(window, { key: "Tab", shiftKey: true })
    expect(document.activeElement).toBe(dentro.at(-1))

    fireEvent.keyDown(window, { key: "Escape" })
    expect(document.querySelector("[data-contenido]")!.hasAttribute("inert")).toBe(false)
  })

  it.each([
    ["la equis", () => fireEvent.click(screen.getAllByRole("button", { name: "Cerrar menú" })[1])],
    ["Escape", () => fireEvent.keyDown(window, { key: "Escape" })],
    ["el fondo", () => fireEvent.click(screen.getAllByRole("button", { name: "Cerrar menú" })[0])],
  ])("«Más» abre el menú y al cerrarlo con %s devuelve el foco", async (_, cerrar) => {
    await montar("ventas")
    const mas = screen.getByRole("button", { name: "Más" })
    const menu = document.getElementById(mas.getAttribute("aria-controls")!)!
    expect(mas.getAttribute("aria-expanded")).toBe("false")
    expect(menu.className).toContain("invisible")

    // Sin enfocarlo antes: Safari no enfoca un botón al tocarlo.
    fireEvent.click(mas)
    expect(mas.getAttribute("aria-expanded")).toBe("true")
    expect(menu.className).not.toContain("invisible")
    expect(menu.contains(document.activeElement)).toBe(true)

    cerrar()
    expect(mas.getAttribute("aria-expanded")).toBe("false")
    expect(document.activeElement).toBe(mas)
  })
})
