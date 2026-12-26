import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { describe, expect, it, vi } from "vitest"

import { listAlertas } from "@/lib/api/alerta"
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
vi.mock("@/lib/api/oportunidad", async (importar) => ({
  ...(await importar<object>()),
  listOportunidadesLookup: vi.fn(async () => []),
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

  it.each([
    [true, "48 horas hábiles", "50 horas hábiles"],
    [undefined, "48 h", "50 h"],
  ])("dice «horas hábiles» solo si la empresa las usa (%s)", async (horas_habiles, umbral, sinActividad) => {
    vi.mocked(listEtapasPipeline).mockResolvedValue([])
    vi.mocked(listAlertas).mockResolvedValueOnce([
      {
        oportunidad_id: "o1",
        ejecutivo_id: "p",
        etapa: "demo_hecha",
        estado_alerta: "alerta",
        horas_transcurridas: 50,
        umbral_alerta_horas: 48,
        horas_habiles,
      },
    ] as never)
    useAuthStore.setState({ perfil: { id: "p", equipo: "administrativo", nombre_completo: "Admin" } as Perfil })
    render(
      <MemoryRouter>
        <AlertasPage />
      </MemoryRouter>,
    )
    expect(await screen.findByText(`Sin actividad reciente (umbral ${umbral})`)).toBeTruthy()
    expect(screen.getByText(sinActividad)).toBeTruthy()
  })
})
