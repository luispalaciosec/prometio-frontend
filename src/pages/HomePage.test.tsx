import { act, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { ProveedoresRoute } from "@/components/auth-routes"
import { getConfiguracionGeneral } from "@/lib/config-api"
import { reiniciarModulos } from "@/lib/modulos-store"
import { HomePage } from "@/pages/HomePage"
import { useAuthStore } from "@/store/auth-store"
import type { Perfil } from "@/types/perfil"

vi.mock("@/lib/config-api", () => ({ getConfiguracionGeneral: vi.fn() }))

const AVISO = "El módulo de proveedores está apagado. Pide a un administrador que lo encienda."

beforeAll(() => {
  window.matchMedia ??= (() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as never
})

function montar(ruta: string) {
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route
          path="/proveedores"
          element={
            <ProveedoresRoute>
              <p>lista de proveedores</p>
            </ProveedoresRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  )
}

describe("inicio y ruta de Proveedores según el módulo", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    reiniciarModulos()
    useAuthStore.setState({ perfil: { equipo: "proveedores" } as Perfil, loading: false })
  })

  it.each(["/", "/proveedores"])("apagado, desde %s el analista ve el aviso y no hay bucle", async (ruta) => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({ modulo_proveedores: false } as never)
    montar(ruta)
    expect(await screen.findByText(AVISO)).toBeTruthy()
    expect(screen.queryByText("lista de proveedores")).toBeNull()
  })

  it("encendido, el inicio del analista lleva a Proveedores", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({} as never)
    montar("/")
    expect(await screen.findByText("lista de proveedores")).toBeTruthy()
  })

  it("si no se puede leer la configuración, todo cuenta como encendido", async () => {
    vi.mocked(getConfiguracionGeneral).mockRejectedValue(new Error("sin red"))
    montar("/")
    expect(await screen.findByText("lista de proveedores")).toBeTruthy()
  })

  it("apagado, a un administrativo la ruta lo devuelve al inicio", async () => {
    useAuthStore.setState({ perfil: { equipo: "administrativo", nombre_completo: "Ana" } as Perfil, loading: false })
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({ modulo_proveedores: false } as never)
    montar("/proveedores")
    await waitFor(() => expect(screen.queryByText("lista de proveedores")).toBeNull())
  })
})

describe("qué inicio ve cada equipo", () => {
  it.each([
    ["ventas", true],
    ["administrativo", true],
    ["marketing", false],
    ["proveedores", false],
  ])("%s", async (equipo, conMiDia) => {
    reiniciarModulos()
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({} as never)
    useAuthStore.setState({ perfil: { id: "p1", nombre_completo: "Ana", equipo, rol_ventas: "vendedor" } as Perfil, loading: false })
    montar("/")
    await act(async () => {})
    expect(screen.queryByRole("button", { name: "Anotar algo que hice" }) !== null).toBe(conMiDia)
  })
})
