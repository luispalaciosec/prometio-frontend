import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { reiniciarUsaPilares } from "@/lib/usa-pilares-store"
import {
  getConfiguracionGeneral,
  listCategoriasServicio,
  upsertCategoriaServicio,
} from "@/lib/config-api"
import { CategoriasServicioPage } from "@/pages/CategoriasServicioPage"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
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
    expect(await screen.findByLabelText(/Pilar/)).toBeTruthy()
  })

  it("con usa_pilares=false no muestra la columna ni el selector y guarda sin pilar", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(config({ usa_pilares: false }))
    render(<CategoriasServicioPage />)
    await screen.findByText("Redes")
    await waitFor(() => expect(screen.queryByRole("columnheader", { name: "Pilar" })).toBeNull())
    fireEvent.click(screen.getByRole("button", { name: "Nueva categoría" }))
    await screen.findByLabelText("Nombre")
    expect(screen.queryByLabelText(/Pilar/)).toBeNull()
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Nueva" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
    await waitFor(() =>
      expect(upsertCategoriaServicio).toHaveBeenCalledWith(
        expect.objectContaining({ nombre: "Nueva", pilar: null }),
      ),
    )
    expect(toast.error).not.toHaveBeenCalled()
  })
})
