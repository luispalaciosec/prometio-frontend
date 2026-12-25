import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { MemoryRouter } from "react-router-dom"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/lib/api-client"
import { listAlertas } from "@/lib/api/alerta"
import { listOportunidades, moverOportunidad } from "@/lib/api/oportunidad"
import { listPerfilesElegiblesEjecutivo } from "@/lib/api/perfiles"
import { listCategoriasServicio, listCausasPerdida, listEtapasPipeline, listServicios } from "@/lib/config-api"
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
vi.mock("@/lib/api/requisitos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/requisitos")>()),
  getRequisitos: vi.fn(async () => null),
}))
vi.mock("@/lib/api/alerta", () => ({ listAlertas: vi.fn() }))
vi.mock("@/lib/api/perfiles", () => ({ listPerfilesElegiblesEjecutivo: vi.fn() }))
vi.mock("@/lib/config-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/config-api")>()),
  listEtapasPipeline: vi.fn(),
  listServicios: vi.fn().mockResolvedValue([]),
  listCategoriasServicio: vi.fn(),
  listCausasPerdida: vi.fn(),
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

function montar() {
  render(
    <MemoryRouter>
      <PipelinePage />
    </MemoryRouter>,
  )
}

const mover = (sobre: string) => act(async () => (dnd.soltar as Soltar)({ active: { id: "o1" }, over: { id: sobre } }))

describe("PipelinePage con etapas de la empresa", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(listServicios).mockResolvedValue([])
    vi.mocked(listCategoriasServicio).mockResolvedValue([])
    vi.mocked(listCausasPerdida).mockResolvedValue([])
    vi.mocked(listPerfilesElegiblesEjecutivo).mockResolvedValue([])
    vi.mocked(listAlertas).mockResolvedValue([])
    vi.mocked(moverOportunidad).mockResolvedValue(oportunidad)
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

  const enEtapa = (etapaCodigo: string) => [{ ...oportunidad, etapa: etapaCodigo }]
  const base = [etapa("detectado", "Detectado", 1), etapa("demo", "Demo", 2)]

  it("si llega una etapa creada después, pide las etapas antes de mostrar", async () => {
    vi.mocked(listEtapasPipeline)
      .mockResolvedValueOnce(base)
      .mockResolvedValue([...base, etapa("piloto", "Piloto", 3)])
    vi.mocked(listOportunidades).mockResolvedValueOnce([oportunidad]).mockResolvedValue(enEtapa("piloto"))
    montar()
    await screen.findByText("Demo")

    await mover("demo")

    expect(await screen.findByRole("heading", { name: "Piloto" })).toBeTruthy()
    expect(screen.queryByText("Sin etapa")).toBeNull()
    expect(listEtapasPipeline).toHaveBeenCalledTimes(2)
  })

  it("una etapa que sigue sin existir queda en Sin etapa, sin pedir en bucle", async () => {
    vi.mocked(listEtapasPipeline).mockResolvedValue(base)
    vi.mocked(listOportunidades).mockResolvedValue(enEtapa("fantasma"))
    montar()

    expect(await screen.findByRole("heading", { name: "Sin etapa" })).toBeTruthy()
    await act(async () => {})
    expect(listEtapasPipeline).toHaveBeenCalledTimes(2)
  })

  it.each(["tablero", "lista"])("si las etapas no cargan muestra el error y Reintentar (%s)", async (vista) => {
    localStorage.setItem("prometio-pipeline-vista", vista)
    vi.mocked(listEtapasPipeline)
      .mockRejectedValueOnce(new ApiError(500, "Error interno del servidor"))
      .mockResolvedValue(base)
    montar()

    expect(await screen.findByText("Error interno del servidor")).toBeTruthy()
    expect(screen.queryByText("Deal o1")).toBeNull()
    expect(screen.queryByText("Sin etapa")).toBeNull()

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))

    expect(await screen.findByText("Deal o1")).toBeTruthy()
    expect(screen.getByText("Detectado")).toBeTruthy()
    expect(screen.queryByText("Error interno del servidor")).toBeNull()
  })

  it("si falla otro catálogo no aparece Sin etapa mientras llegan las etapas", async () => {
    localStorage.setItem("prometio-pipeline-vista", "lista")
    let llegan!: (etapas: EtapaPipeline[]) => void
    vi.mocked(listEtapasPipeline).mockReturnValue(new Promise((resolve) => (llegan = resolve)))
    vi.mocked(listServicios).mockRejectedValue(new Error("sin servicios"))
    montar()
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("sin servicios"))

    expect(screen.queryByText("Sin etapa")).toBeNull()
    expect(screen.queryByText("Deal o1")).toBeNull()

    await act(async () => llegan(base))
    expect(await screen.findByText("Detectado")).toBeTruthy()
    expect(screen.queryByText("Sin etapa")).toBeNull()
  })

  it("si dos peticiones de etapas se cruzan, vale la última aunque llegue primero", async () => {
    let llegaVieja!: (etapas: EtapaPipeline[]) => void
    vi.mocked(listEtapasPipeline)
      .mockResolvedValueOnce(base)
      .mockReturnValueOnce(new Promise((resolve) => (llegaVieja = resolve)))
      .mockResolvedValue([...base, etapa("piloto", "Piloto", 3)])
    vi.mocked(moverOportunidad).mockRejectedValue(new ApiError(422, "Esa etapa ya no existe."))
    montar()
    await screen.findByText("Demo")

    await mover("demo")
    await mover("demo")
    expect(await screen.findByText("Piloto")).toBeTruthy()

    await act(async () => llegaVieja([base[0]]))
    expect(screen.getByText("Piloto")).toBeTruthy()
    expect(screen.getByText("Demo")).toBeTruthy()
  })

  it("el error de etapas se quita cuando ya no queda ningún código desconocido", async () => {
    vi.mocked(listEtapasPipeline).mockResolvedValueOnce(base).mockRejectedValue(new ApiError(500, "Error interno"))
    vi.mocked(listOportunidades).mockResolvedValueOnce(enEtapa("fantasma")).mockResolvedValue([oportunidad])
    montar()
    expect(await screen.findByText("Error interno")).toBeTruthy()

    await act(async () => useAuthStore.setState((s) => ({ perfil: { ...s.perfil! } })))

    expect(await screen.findByText("Deal o1")).toBeTruthy()
    expect(screen.queryByText("Error interno")).toBeNull()
  })

  it("una lista vieja que llega tarde no devuelve la tarjeta movida a su etapa anterior", async () => {
    vi.mocked(listEtapasPipeline).mockResolvedValue([...base, etapa("piloto", "Piloto", 3)])
    let llegaVieja!: (filas: OportunidadKanban[]) => void
    vi.mocked(listOportunidades)
      .mockResolvedValueOnce([oportunidad])
      .mockReturnValueOnce(new Promise((resolve) => (llegaVieja = resolve)))
      .mockResolvedValue(enEtapa("piloto"))
    vi.mocked(moverOportunidad).mockImplementation(async ({ etapa: codigo }) => ({ ...oportunidad, etapa: codigo }))
    montar()
    await screen.findByText("Demo")
    const enPiloto = () =>
      screen.getByRole("heading", { name: "Piloto" }).closest("section")!.textContent!.includes("Deal o1")

    await mover("demo")
    await mover("piloto")
    expect(enPiloto()).toBe(true)
    await act(async () => llegaVieja(enEtapa("demo")))
    expect(enPiloto()).toBe(true)
  })

  it("al cambiar de alcance vale la última lista pedida, aunque la anterior llegue después", async () => {
    vi.mocked(listEtapasPipeline).mockResolvedValue(base)
    let llegaEquipo!: (filas: OportunidadKanban[]) => void
    vi.mocked(listOportunidades)
      .mockReturnValueOnce(new Promise((resolve) => (llegaEquipo = resolve)))
      .mockResolvedValue([oportunidad])
    montar()
    await act(async () => {})
    fireEvent.click(screen.getByRole("button", { name: "Lo mío" }))
    expect(await screen.findByText("Deal o1")).toBeTruthy()

    await act(async () => llegaEquipo([{ ...oportunidad, id: "o9", nombre: "Deal ajeno" }]))
    expect(screen.getByText("Deal o1")).toBeTruthy()
    expect(screen.queryByText("Deal ajeno")).toBeNull()
  })

  it("un movimiento que termina después de cambiar de alcance recarga el alcance nuevo", async () => {
    vi.mocked(listEtapasPipeline).mockResolvedValue(base)
    vi.mocked(listOportunidades).mockResolvedValue([oportunidad])
    let llega!: (movida: OportunidadKanban) => void
    vi.mocked(moverOportunidad).mockReturnValue(new Promise((resolve) => (llega = resolve)))
    montar()
    await screen.findByText("Demo")
    await mover("demo")
    fireEvent.click(screen.getByRole("button", { name: "Lo mío" }))
    await screen.findByText("Deal o1")

    await act(async () => llega({ ...oportunidad, etapa: "demo" }))
    expect(vi.mocked(listOportunidades).mock.lastCall![0].scope).toBe("mio")
  })
})
