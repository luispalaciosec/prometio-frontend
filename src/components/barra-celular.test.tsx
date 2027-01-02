import { fireEvent, render, screen, within } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { AppShell } from "@/components/app-shell"
import { ThemeProvider } from "@/components/theme-provider"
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
  afterEach(() => estilos.remove())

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

    mas.focus()
    fireEvent.click(mas)
    expect(mas.getAttribute("aria-expanded")).toBe("true")
    expect(menu.className).not.toContain("invisible")
    expect(menu.contains(document.activeElement)).toBe(true)

    cerrar()
    expect(mas.getAttribute("aria-expanded")).toBe("false")
    expect(document.activeElement).toBe(mas)
  })
})
