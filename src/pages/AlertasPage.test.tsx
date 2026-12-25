import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { describe, expect, it, vi } from "vitest"

import { listEtapasPipeline } from "@/lib/config-api"
import { AlertasPage } from "@/pages/AlertasPage"
import { useAuthStore } from "@/store/auth-store"
import type { Perfil } from "@/types/perfil"

vi.mock("@/lib/api/alerta", () => ({
  listAlertas: vi.fn().mockResolvedValue([
    {
      oportunidad_id: "o1",
      contacto_id: "c",
      empresa_id: "e",
      ejecutivo_id: "p",
      etapa: "demo_hecha",
      estado_alerta: "alerta",
      horas_sin_actividad: 50,
    },
  ]),
}))
vi.mock("@/lib/config-api", () => ({ listEtapasPipeline: vi.fn() }))

describe("AlertasPage", () => {
  it("nombra también una etapa archivada", async () => {
    vi.mocked(listEtapasPipeline).mockResolvedValue([
      { id: "1", codigo: "demo_hecha", nombre: "Demo hecha", orden: 2, activa: false },
    ] as never)
    useAuthStore.setState({ perfil: { id: "p", equipo: "administrativo", nombre_completo: "Admin" } as Perfil })
    render(
      <MemoryRouter>
        <AlertasPage />
      </MemoryRouter>,
    )
    expect(await screen.findByText("Demo hecha")).toBeTruthy()
    expect(listEtapasPipeline).toHaveBeenCalledWith({ archivadas: true })
  })
})
