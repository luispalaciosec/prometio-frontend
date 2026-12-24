import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PILARES_DE_HOY, listPilares } from "@/lib/api/pilar"
import { reiniciarPilares } from "@/lib/pilares-store"
import { useAuthStore } from "@/store/auth-store"
import type { Perfil } from "@/types/perfil"
import { reiniciarUsaPilares } from "@/lib/usa-pilares-store"
import {
  getConfiguracionGeneral,
  listCategoriasServicio,
  upsertCategoriaServicio,
} from "@/lib/config-api"
import { CategoriasServicioPage } from "@/pages/CategoriasServicioPage"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/api/pilar", async (original) => ({
  ...(await original<typeof import("@/lib/api/pilar")>()),
  listPilares: vi.fn(),
}))
vi.mock("@/lib/config-api", () => ({
  MOCK_ORGANIZACION_ID: "org",
  getConfiguracionGeneral: vi.fn(),
  listCategoriasServicio: vi.fn(),
  upsertCategoriaServicio: vi.fn(),
  deleteCategoriaServicio: vi.fn(),
}))

function config(extra: Partial<ConfiguracionGeneral>): ConfiguracionGeneral {
  return extra as ConfiguracionGeneral
}

describe("CategoriasServicioPage y pilares", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    reiniciarUsaPilares()
    reiniciarPilares()
    vi.mocked(listPilares).mockResolvedValue(PILARES_DE_HOY.map((p) => ({ ...p, id: p.clave })))
    useAuthStore.setState({ perfil: { equipo: "administrativo", organizacion_id: "org" } as Perfil })
    vi.mocked(listCategoriasServicio).mockResolvedValue([
      { id: "c1", organizacion_id: "org", nombre: "Redes", pilar: "marca" },
    ])
    vi.mocked(upsertCategoriaServicio).mockResolvedValue({
      id: "c2",
      organizacion_id: "org",
      nombre: "Nueva",
      pilar: null,
    })
  })

  it("sin usa_pilares en la configuración se ve igual que hoy", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(config({}))
    render(<CategoriasServicioPage />)
    await screen.findByText("Redes")
    expect(screen.getByRole("columnheader", { name: "Pilar" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Nueva categoría" }))
    expect(await screen.findByRole("combobox", { name: /Pilar/ })).toBeTruthy()
  })

  it("con usa_pilares=false no muestra la columna ni el selector y guarda sin pilar", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(config({ usa_pilares: false }))
    render(<CategoriasServicioPage />)
    await screen.findByText("Redes")
    await waitFor(() => expect(screen.queryByRole("columnheader", { name: "Pilar" })).toBeNull())
    fireEvent.click(screen.getByRole("button", { name: "Nueva categoría" }))
    await screen.findByLabelText("Nombre")
    expect(screen.queryByLabelText(/Pilar/)).toBeNull()
    expect(screen.queryByRole("heading", { name: "Pilares" })).toBeNull()
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Nueva" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
    await waitFor(() =>
      expect(upsertCategoriaServicio).toHaveBeenCalledWith(
        expect.objectContaining({ nombre: "Nueva", pilar: null }),
      ),
    )
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("con pilares muestra el editor y un desactivado solo se ofrece si ya lo tiene la categoría", async () => {
    Element.prototype.hasPointerCapture ??= () => false
    Element.prototype.scrollIntoView ??= () => {}
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(config({}))
    vi.mocked(listPilares).mockResolvedValue(
      PILARES_DE_HOY.map((p) => ({ ...p, id: p.clave, activo: p.clave !== "marca" })),
    )
    render(<CategoriasServicioPage />)
    expect(await screen.findByRole("heading", { name: "Pilares" })).toBeTruthy()
    const abrir = async (boton: string) => {
      fireEvent.click(screen.getByRole("button", { name: boton }))
      fireEvent.pointerDown(await screen.findByRole("combobox", { name: /Pilar/ }), {
        button: 0,
        ctrlKey: false,
        pointerType: "mouse",
      })
      return (await screen.findAllByRole("option")).map((o) => o.textContent)
    }
    expect(await abrir("Editar")).toContain("Marca (desactivado)")
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" })
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar" }))
    expect(await abrir("Nueva categoría")).toEqual(["Crecimiento", "Transformación", "Transversal"])
  })
})
