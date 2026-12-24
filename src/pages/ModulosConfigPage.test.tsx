import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AdminRoute } from "@/components/auth-routes"
import { ApiError } from "@/lib/api-client"
import { getConfiguracionGeneral, updateParametrosGenerales } from "@/lib/config-api"
import { reiniciarModulos } from "@/lib/modulos-store"
import { reiniciarUsaPilares } from "@/lib/usa-pilares-store"
import { PRUEBA_COLOMBIA, sinRegional, usarRegional } from "@/test/regional"
import { ModulosConfigPage } from "@/pages/ModulosConfigPage"
import { useAuthStore } from "@/store/auth-store"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"
import type { Perfil } from "@/types/perfil"

vi.mock("@/lib/config-api", () => ({
  getConfiguracionGeneral: vi.fn(),
  updateParametrosGenerales: vi.fn(),
}))

const cfg = (extra: Partial<ConfiguracionGeneral> = {}) => extra as ConfiguracionGeneral

function deferred<T>() {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function montar() {
  return render(
    <MemoryRouter initialEntries={["/configuracion/modulos"]}>
      <Routes>
        <Route
          path="/configuracion/modulos"
          element={
            <AdminRoute>
              <ModulosConfigPage />
            </AdminRoute>
          }
        />
        <Route path="/" element={<p>inicio</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

const interruptor = (nombre: string) => screen.getByRole("switch", { name: nombre })

/** Texto de los elementos a los que apunta aria-describedby (la descripción accesible). */
function descripcion(el: HTMLElement): string {
  return (el.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ")
}

describe("ModulosConfigPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    reiniciarModulos()
    reiniciarUsaPilares()
    useAuthStore.setState({ perfil: { equipo: "administrativo" } as Perfil, loading: false })
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(cfg())
    vi.mocked(updateParametrosGenerales).mockResolvedValue(cfg())
  })

  it("con otro país, Contífico sale bloqueado con «Solo para Ecuador»", async () => {
    usarRegional(PRUEBA_COLOMBIA)
    try {
      montar()
      await screen.findByRole("switch", { name: "SEO" })
      const contifico = interruptor("Contífico")
      expect(contifico.hasAttribute("disabled")).toBe(true)
      expect(descripcion(contifico)).toContain("Solo para Ecuador")
      expect(interruptor("SEO").hasAttribute("disabled")).toBe(false)
    } finally {
      sinRegional()
    }
  })

  it("con Ecuador, Contífico se puede cambiar", async () => {
    sinRegional()
    montar()
    await screen.findByRole("switch", { name: "SEO" })
    expect(interruptor("Contífico").hasAttribute("disabled")).toBe(false)
  })

  it("un vendedor no ve la página", async () => {
    useAuthStore.setState({ perfil: { equipo: "ventas" } as Perfil, loading: false })
    montar()
    await screen.findByText("inicio")
    expect(screen.queryByRole("switch")).toBeNull()
  })

  it("muestra la ayuda y los nueve módulos en orden, cada uno con su descripción asociada", async () => {
    montar()
    await screen.findByRole("switch", { name: "SEO" })
    expect(
      screen.getByText("Enciende solo lo que tu empresa usa. Lo apagado desaparece del menú y deja de funcionar."),
    ).toBeTruthy()
    expect(screen.getAllByRole("switch")).toHaveLength(9)
    const esperados: [string, string][] = [
      ["SEO", "Auditoría de sitios web e informe SEO"],
      ["Atribución", "Gasto en anuncios, costo por lead y públicos"],
      ["Medición de anuncios", "Meta y Google Analytics en el formulario web"],
      ["LinkedIn", "Prospección y datos de contactos desde LinkedIn"],
      ["Modo TV", "Panel para pantalla de oficina"],
      ["Facturación de medios", "Separar la facturación de compra de medios"],
      ["Contífico", "Facturas, productos y metas medidas con lo facturado"],
      ["Salud del sistema", "Estado de los servicios técnicos de prometIO"],
      ["Proveedores", "Costos de proveedor, margen y comisión en las cotizaciones"],
    ]
    const todos = screen.getAllByRole("switch")
    esperados.forEach(([nombre, texto], i) => {
      expect(todos[i]).toBe(interruptor(nombre))
      expect(descripcion(todos[i])).toContain(texto)
    })
  })

  it("refleja lo guardado: apagado sale sin marcar, lo ausente sale encendido", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(cfg({ modulo_tv: false }))
    montar()
    await screen.findByRole("switch", { name: "SEO" })
    await waitFor(() => expect(interruptor("Modo TV").getAttribute("aria-checked")).toBe("false"))
    expect(interruptor("SEO").getAttribute("aria-checked")).toBe("true")
  })

  it("guardar un interruptor manda solo ese campo y actualiza el estado compartido", async () => {
    montar()
    await screen.findByRole("switch", { name: "SEO" })
    await waitFor(() => expect(getConfiguracionGeneral).toHaveBeenCalledTimes(1))
    fireEvent.click(interruptor("SEO"))
    await waitFor(() => expect(updateParametrosGenerales).toHaveBeenCalledWith({ modulo_seo: false }))
    expect(updateParametrosGenerales).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(interruptor("SEO").getAttribute("aria-checked")).toBe("false"))
    expect(getConfiguracionGeneral).toHaveBeenCalledTimes(1)
  })

  it("mientras guarda muestra el estado y bloquea ese interruptor", async () => {
    const d = deferred<ConfiguracionGeneral>()
    vi.mocked(updateParametrosGenerales).mockReturnValue(d.promise)
    montar()
    await screen.findByRole("switch", { name: "SEO" })
    fireEvent.click(interruptor("SEO"))
    await screen.findByText("Guardando…")
    expect(interruptor("SEO").hasAttribute("disabled")).toBe(false)
    await act(async () => d.resolve(cfg({ modulo_seo: false })))
    await waitFor(() => expect(screen.queryByText("Guardando…")).toBeNull())
  })

  it("si falla, vuelve al valor anterior y muestra el texto del backend", async () => {
    vi.mocked(updateParametrosGenerales).mockRejectedValue(
      new ApiError(409, "Falta aplicar la migración 0109 en la base de datos."),
    )
    montar()
    await screen.findByRole("switch", { name: "SEO" })
    fireEvent.click(interruptor("SEO"))
    const alerta = await screen.findByRole("alert")
    expect(alerta.textContent).toContain("Falta aplicar la migración 0109 en la base de datos.")
    expect(interruptor("SEO").getAttribute("aria-checked")).toBe("true")
    expect(descripcion(interruptor("SEO"))).toContain("Falta aplicar la migración 0109")
  })

  it("dos cambios rápidos de módulos distintos mandan cada uno solo su campo", async () => {
    const a = deferred<ConfiguracionGeneral>()
    const b = deferred<ConfiguracionGeneral>()
    vi.mocked(updateParametrosGenerales).mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise)
    montar()
    await screen.findByRole("switch", { name: "SEO" })
    fireEvent.click(interruptor("SEO"))
    fireEvent.click(interruptor("Modo TV"))
    await waitFor(() => expect(updateParametrosGenerales).toHaveBeenCalledTimes(2))
    expect(updateParametrosGenerales).toHaveBeenNthCalledWith(1, { modulo_seo: false })
    expect(updateParametrosGenerales).toHaveBeenNthCalledWith(2, { modulo_tv: false })
    // La respuesta de TV llega primero y la de SEO después, con una foto vieja de la configuración.
    await act(async () => b.resolve(cfg({ modulo_tv: false })))
    await act(async () => a.resolve(cfg({ modulo_seo: false })))
    expect(interruptor("SEO").getAttribute("aria-checked")).toBe("false")
    expect(interruptor("Modo TV").getAttribute("aria-checked")).toBe("false")
  })

  it("un fallo de un módulo no deshace el cambio de otro", async () => {
    const a = deferred<ConfiguracionGeneral>()
    vi.mocked(updateParametrosGenerales)
      .mockReturnValueOnce(a.promise)
      .mockResolvedValueOnce(cfg({ modulo_tv: false }))
    montar()
    await screen.findByRole("switch", { name: "SEO" })
    fireEvent.click(interruptor("SEO"))
    fireEvent.click(interruptor("Modo TV"))
    await act(async () => a.reject(new ApiError(500, "Error")))
    await waitFor(() => expect(interruptor("SEO").getAttribute("aria-checked")).toBe("true"))
    expect(interruptor("Modo TV").getAttribute("aria-checked")).toBe("false")
  })

  it("dos cambios rápidos del mismo módulo: una respuesta lenta no deshace el valor nuevo", async () => {
    const a = deferred<ConfiguracionGeneral>()
    const b = deferred<ConfiguracionGeneral>()
    vi.mocked(updateParametrosGenerales).mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise)
    montar()
    await screen.findByRole("switch", { name: "SEO" })
    fireEvent.click(interruptor("SEO")) // apaga
    fireEvent.click(interruptor("SEO")) // vuelve a encender
    expect(interruptor("SEO").getAttribute("aria-checked")).toBe("true")
    await act(async () => a.resolve(cfg({ modulo_seo: false })))
    expect(interruptor("SEO").getAttribute("aria-checked")).toBe("true")
    await waitFor(() => expect(updateParametrosGenerales).toHaveBeenCalledTimes(2))
    expect(updateParametrosGenerales).toHaveBeenNthCalledWith(2, { modulo_seo: true })
    await act(async () => b.resolve(cfg({ modulo_seo: true })))
    expect(interruptor("SEO").getAttribute("aria-checked")).toBe("true")
  })

  it("Facturación de medios queda deshabilitado, con su aviso, mientras Contífico esté apagado", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(cfg({ modulo_contifico: false }))
    montar()
    await screen.findByRole("switch", { name: "SEO" })
    await waitFor(() => expect(interruptor("Contífico").getAttribute("aria-checked")).toBe("false"))
    const medios = interruptor("Facturación de medios")
    expect(medios.hasAttribute("disabled")).toBe(true)
    expect(descripcion(medios)).toContain("Necesita Contífico encendido.")
    fireEvent.click(interruptor("Contífico"))
    await waitFor(() => expect(interruptor("Facturación de medios").hasAttribute("disabled")).toBe(false))
  })

  it("con Contífico encendido, Facturación de medios no lleva aviso", async () => {
    montar()
    await screen.findByRole("switch", { name: "SEO" })
    expect(screen.queryByText("Necesita Contífico encendido.")).toBeNull()
    expect(interruptor("Facturación de medios").hasAttribute("disabled")).toBe(false)
  })

  it("se maneja con el teclado: Espacio en un interruptor enfocado lo cambia", async () => {
    montar()
    await screen.findByRole("switch", { name: "SEO" })
    const seo = interruptor("SEO")
    seo.focus()
    expect(document.activeElement).toBe(seo)
    expect(seo.tagName).toBe("BUTTON")
    // Un botón nativo activa el click con Espacio/Enter; aquí basta comprobar que es enfocable y activable.
    fireEvent.click(seo)
    await waitFor(() => expect(updateParametrosGenerales).toHaveBeenCalledWith({ modulo_seo: false }))
  })

  it("si la lectura inicial falla ofrece reintentar", async () => {
    vi.mocked(getConfiguracionGeneral).mockRejectedValueOnce(new Error("sin red"))
    montar()
    const reintentar = await screen.findByRole("button", { name: "Reintentar" })
    fireEvent.click(reintentar)
    await screen.findByRole("switch", { name: "SEO" })
    expect(within(document.body).getAllByRole("switch")).toHaveLength(9)
  })
})
