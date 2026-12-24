import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { UsuariosPage } from "@/pages/UsuariosPage"
import { useAuthStore } from "@/store/auth-store"
import { apagarModulos, sinConfigurarModulos } from "@/test/modulos"

const apiFetch = vi.hoisted(() => vi.fn())
const toast = vi.hoisted(() => ({ success: vi.fn(), warning: vi.fn(), info: vi.fn(), error: vi.fn() }))

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiFetch,
}))
vi.mock("sonner", () => ({ toast }))

const vendedora = { id: "p-ana", nombre_completo: "Ana Vendedora", equipo: "ventas", rol_ventas: "vendedor", activo: true }

/** Respuesta simulada de POST /perfiles/{id}/desactivar: nunca se desactiva a nadie real. */
function simularDesactivacion(extra: Record<string, number>) {
  apiFetch.mockImplementation((path: string, init?: RequestInit) => {
    if (path === `/perfiles/${vendedora.id}/desactivar` && init?.method === "POST") {
      return Promise.resolve({ ...vendedora, activo: false, email: "ana@ejemplo.ec", created_at: "2026-01-01", ...extra })
    }
    return Promise.resolve([vendedora])
  })
}

describe("UsuariosPage: avisos al desactivar", () => {
  beforeEach(() => {
    apiFetch.mockReset()
    Object.values(toast).forEach((fn) => fn.mockReset())
    useAuthStore.setState({
      perfil: {
        id: "p-admin",
        organizacion_id: "o",
        nombre_completo: "Admin",
        email: "admin@ejemplo.ec",
        equipo: "administrativo",
        rol_ventas: null,
        tema_preferido: "light",
        activo: true,
        created_at: "",
      },
    })
  })

  async function desactivarAna() {
    render(
      <MemoryRouter>
        <UsuariosPage />
      </MemoryRouter>,
    )
    fireEvent.click(await screen.findByRole("button", { name: "Desactivar" }))
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
  }

  it("cuenta leads y oportunidades reasignados y los que quedaron", async () => {
    simularDesactivacion({ leads_reasignados: 3, leads_sin_reasignar: 1, oportunidades_reasignadas: 2 })
    await desactivarAna()
    expect(toast.success).toHaveBeenCalledWith("Usuario desactivado. Se reasignaron 3 leads y 2 oportunidades.")
    expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining("1 lead quedó sin reasignar"), expect.anything())
    expect(toast.info).toHaveBeenCalledWith(
      "Revisa sus otras oportunidades en Pipeline: no se reparten solas.",
      expect.objectContaining({ action: expect.objectContaining({ label: "Ver en Pipeline" }) }),
    )
  })

  it("sin leads ni oportunidades, solo confirma y recuerda revisar el Pipeline", async () => {
    simularDesactivacion({ leads_reasignados: 0, leads_sin_reasignar: 0 })
    await desactivarAna()
    expect(toast.success).toHaveBeenCalledWith("Usuario desactivado.")
    expect(toast.warning).not.toHaveBeenCalled()
    expect(toast.info).toHaveBeenCalledTimes(1)
  })
})

describe("UsuariosPage: equipo Marketing según los módulos", () => {
  const marketing = { id: "p-mar", nombre_completo: "Mario Marketing", equipo: "marketing", rol_ventas: null, activo: true }

  beforeAll(() => {
    // jsdom no trae lo que el Select de Radix usa al abrirse.
    Element.prototype.hasPointerCapture ??= () => false
    Element.prototype.releasePointerCapture ??= () => {}
    Element.prototype.scrollIntoView ??= () => {}
  })

  beforeEach(() => {
    apiFetch.mockReset()
    apiFetch.mockImplementation((path: string) =>
      Promise.resolve(
        path === `/perfiles/${marketing.id}`
          ? { ...marketing, email: "m@ejemplo.ec", created_at: "2026-01-01" }
          : path.startsWith("/perfiles")
            ? [vendedora, marketing]
            : {},
      ),
    )
    useAuthStore.setState({
      perfil: {
        id: "p-admin",
        organizacion_id: "o",
        nombre_completo: "Admin",
        email: "admin@ejemplo.ec",
        equipo: "administrativo",
        rol_ventas: null,
        tema_preferido: "light",
        activo: true,
        created_at: "",
      },
    })
  })

  function abrirSelect(id: string) {
    const trigger = document.getElementById(id)!
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: "mouse" })
    return screen.findByRole("listbox")
  }

  async function opcionesDeInvitar() {
    render(
      <MemoryRouter>
        <UsuariosPage />
      </MemoryRouter>,
    )
    fireEvent.click(await screen.findByRole("button", { name: "Invitar usuario" }))
    const lista = await abrirSelect("invitar-equipo")
    return within(lista)
      .getAllByRole("option")
      .map((o) => o.textContent)
  }

  it("sin módulos apagados invitar ofrece los cuatro equipos como hoy", async () => {
    sinConfigurarModulos()
    expect(await opcionesDeInvitar()).toEqual(["Administrativo", "Ventas", "Marketing", "Analista de proveedores"])
  })

  it.each(["seo", "atribucion", "medicion_ads"] as const)("con solo %s encendido sigue ofreciendo Marketing", async (queda) => {
    apagarModulos(...(["seo", "atribucion", "medicion_ads"] as const).filter((c) => c !== queda))
    expect(await opcionesDeInvitar()).toContain("Marketing")
  })

  it("con los tres módulos de marketing apagados invitar no ofrece Marketing, pero sí Proveedores", async () => {
    apagarModulos("seo", "atribucion", "medicion_ads")
    const opciones = await opcionesDeInvitar()
    expect(opciones).not.toContain("Marketing")
    expect(opciones).toContain("Analista de proveedores")
  })

  it("con Proveedores apagado invitar no ofrece «Analista de proveedores»", async () => {
    apagarModulos("proveedores")
    expect(await opcionesDeInvitar()).toEqual(["Administrativo", "Ventas", "Marketing"])
  })

  it("con Proveedores apagado, quien ya es analista conserva el equipo al editarlo", async () => {
    apagarModulos("proveedores")
    const analista = { ...marketing, id: "p-pro", nombre_completo: "Paula Proveedores", equipo: "proveedores" }
    apiFetch.mockImplementation((path: string) =>
      Promise.resolve(
        path === `/perfiles/${analista.id}`
          ? { ...analista, email: "p@ejemplo.ec", created_at: "2026-01-01" }
          : path.startsWith("/perfiles")
            ? [analista]
            : {},
      ),
    )
    render(
      <MemoryRouter>
        <UsuariosPage />
      </MemoryRouter>,
    )
    const fila = (await screen.findByText("Paula Proveedores")).closest("tr")!
    expect(within(fila).getByText("Analista de proveedores")).toBeTruthy()
    fireEvent.click(within(fila).getByRole("button", { name: "Editar" }))
    await waitFor(() => expect(document.getElementById("editar-equipo")).not.toBeNull())
    const lista = await abrirSelect("editar-equipo")
    expect(within(lista).getAllByRole("option").map((o) => o.textContent)).toContain("Analista de proveedores")
  })

  it("quien ya es de Marketing conserva el equipo y su valor al editarlo", async () => {
    apagarModulos("seo", "atribucion", "medicion_ads")
    render(
      <MemoryRouter>
        <UsuariosPage />
      </MemoryRouter>,
    )
    const fila = (await screen.findByText("Mario Marketing")).closest("tr")!
    fireEvent.click(within(fila).getByRole("button", { name: "Editar" }))
    await waitFor(() => expect(document.getElementById("editar-equipo")).not.toBeNull())
    expect(document.getElementById("editar-equipo")!.textContent).toContain("Marketing")
    const lista = await abrirSelect("editar-equipo")
    expect(within(lista).getAllByRole("option").map((o) => o.textContent)).toContain("Marketing")
  })

  it("al cambiar el equipo de alguien de Marketing, puede volver a Marketing sin reabrir", async () => {
    apagarModulos("seo", "atribucion", "medicion_ads")
    render(
      <MemoryRouter>
        <UsuariosPage />
      </MemoryRouter>,
    )
    const fila = (await screen.findByText("Mario Marketing")).closest("tr")!
    fireEvent.click(within(fila).getByRole("button", { name: "Editar" }))
    await waitFor(() => expect(document.getElementById("editar-equipo")).not.toBeNull())
    let lista = await abrirSelect("editar-equipo")
    fireEvent.click(within(lista).getByRole("option", { name: "Ventas" }))
    await waitFor(() => expect(document.getElementById("editar-equipo")!.textContent).toContain("Ventas"))
    lista = await abrirSelect("editar-equipo")
    expect(within(lista).getAllByRole("option").map((o) => o.textContent)).toContain("Marketing")
  })

  it("editar a alguien de Ventas con Marketing apagado no ofrece Marketing", async () => {
    apagarModulos("seo", "atribucion", "medicion_ads")
    apiFetch.mockImplementation((path: string) =>
      Promise.resolve(
        path === `/perfiles/${vendedora.id}`
          ? { ...vendedora, email: "a@ejemplo.ec", created_at: "2026-01-01" }
          : path.startsWith("/perfiles")
            ? [vendedora, marketing]
            : {},
      ),
    )
    render(
      <MemoryRouter>
        <UsuariosPage />
      </MemoryRouter>,
    )
    const fila = (await screen.findByText("Ana Vendedora")).closest("tr")!
    fireEvent.click(within(fila).getByRole("button", { name: "Editar" }))
    await waitFor(() => expect(document.getElementById("editar-equipo")).not.toBeNull())
    const lista = await abrirSelect("editar-equipo")
    expect(within(lista).getAllByRole("option").map((o) => o.textContent)).not.toContain("Marketing")
  })
})
