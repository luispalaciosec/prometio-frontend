import { act, render, screen, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { MemoryRouter } from "react-router-dom"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/lib/api-client"
import { listOportunidades, moverOportunidad } from "@/lib/api/oportunidad"
import { listEtapasPipeline } from "@/lib/config-api"
import { PipelinePage } from "@/pages/PipelinePage"
import { useAuthStore } from "@/store/auth-store"
import type { EtapaPipeline } from "@/types/etapa-pipeline"
import type { OportunidadKanban } from "@/types/oportunidad"

type Soltar = (event: { active: { id: string }; over: { id: string } | null }) => void
const dnd = vi.hoisted(() => ({ soltar: null as unknown }))

vi.mock("@dnd-kit/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dnd-kit/core")>()),
  DndContext: ({ children, onDragEnd }: { children: ReactNode; onDragEnd: Soltar }) => {
    dnd.soltar = onDragEnd
    return <>{children}</>
  },
}))
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock("@/lib/api/oportunidad", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/oportunidad")>()),
  listOportunidades: vi.fn(),
  moverOportunidad: vi.fn(),
}))
vi.mock("@/lib/api/alerta", () => ({ listAlertas: vi.fn().mockResolvedValue([]) }))
vi.mock("@/lib/api/perfiles", () => ({ listPerfilesElegiblesEjecutivo: vi.fn().mockResolvedValue([]) }))
vi.mock("@/lib/config-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/config-api")>()),
  listEtapasPipeline: vi.fn(),
  listServicios: vi.fn().mockResolvedValue([]),
  listCategoriasServicio: vi.fn().mockResolvedValue([]),
  listCausasPerdida: vi.fn().mockResolvedValue([]),
}))

const etapa = (codigo: string, nombre: string, orden: number) =>
  ({ id: codigo, codigo, nombre, orden }) as EtapaPipeline

const oportunidad = {
  id: "o1",
  nombre: "Deal o1",
  etapa: "detectado",
  valor_referencial: 100,
  valor_cotizado: null,
  lead_score: 0,
  contacto: { id: "c", nombre_completo: "Contacto" },
  empresa: { id: "e", nombre: "Empresa" },
  ejecutivo: { id: "p", nombre_completo: "Ejecutivo" },
  created_at: "2026-01-01T00:00:00Z",
  fecha_ultima_actividad: null,
} as unknown as OportunidadKanban

describe("PipelinePage: mover con error", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.setItem("prometio-pipeline-vista", "tablero")
    vi.mocked(listOportunidades).mockResolvedValue([oportunidad])
    useAuthStore.setState({
      perfil: {
        id: "p",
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

  it.each([
    [422, "Esa etapa ya no existe. Actualiza la pantalla."],
    [409, "Otra persona movió esta oportunidad."],
  ])("etapa quitada: avisa y recarga (%i)", async (status, mensaje) => {
    vi.mocked(listEtapasPipeline)
      .mockResolvedValueOnce([etapa("detectado", "Detectado", 1), etapa("vieja", "Etapa vieja", 2)])
      .mockResolvedValue([etapa("detectado", "Detectado", 1), etapa("nueva", "Etapa nueva", 2)])
    vi.mocked(moverOportunidad).mockRejectedValue(new ApiError(status, mensaje))
    render(
      <MemoryRouter>
        <PipelinePage />
      </MemoryRouter>,
    )
    await screen.findByText("Etapa vieja")

    await act(async () => (dnd.soltar as Soltar)({ active: { id: "o1" }, over: { id: "vieja" } }))

    expect(toast.error).toHaveBeenCalledWith(mensaje)
    expect(await screen.findByText("Etapa nueva")).toBeTruthy()
    expect(screen.queryByText("Etapa vieja")).toBeNull()
    await waitFor(() => expect(listOportunidades).toHaveBeenCalledTimes(2))
    expect(screen.getByText("Deal o1")).toBeTruthy()
  })
})
