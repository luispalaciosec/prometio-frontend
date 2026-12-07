import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PipelinePage } from "@/pages/PipelinePage"
import { useAuthStore } from "@/store/auth-store"
import type { OportunidadKanban } from "@/types/oportunidad"

function oportunidad(id: string, contacto: string, ejecutivoId: string, ejecutivo: string): OportunidadKanban {
  return {
    id,
    nombre: null,
    contacto_id: `c-${id}`,
    empresa_id: `e-${id}`,
    ejecutivo_id: ejecutivoId,
    etapa: "clasificacion",
    valor_referencial: 1000,
    valor_cotizado: null,
    probabilidad_cierre: 10,
    servicios_ids: [],
    activo: true,
    contacto: { id: `c-${id}`, nombre_completo: contacto },
    empresa: { id: `e-${id}`, nombre: `Empresa ${id}` },
    ejecutivo: { id: ejecutivoId, nombre_completo: ejecutivo },
  } as unknown as OportunidadKanban
}

vi.mock("@/lib/api/oportunidad", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/oportunidad")>()),
  listOportunidades: vi.fn().mockResolvedValue([
    oportunidad("o1", "Contacto de Ana", "p-ana", "Ana Vendedora"),
    oportunidad("o2", "Contacto de Beto", "p-beto", "Beto Vendedor"),
  ]),
}))
vi.mock("@/lib/api/alerta", () => ({ listAlertas: vi.fn().mockResolvedValue([]) }))
vi.mock("@/lib/api/perfiles", () => ({ listPerfilesElegiblesEjecutivo: vi.fn().mockResolvedValue([]) }))
vi.mock("@/lib/config-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/config-api")>()),
  listEtapasPipeline: vi
    .fn()
    .mockResolvedValue([{ codigo: "clasificacion", nombre: "Clasificación", orden: 1, probabilidad_default: 10 }]),
  listServicios: vi.fn().mockResolvedValue([]),
  listCategoriasServicio: vi.fn().mockResolvedValue([]),
  listCausasPerdida: vi.fn().mockResolvedValue([]),
}))

function montar(url: string) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <PipelinePage />
    </MemoryRouter>,
  )
}

describe("PipelinePage: ?ejecutivo= en la URL", () => {
  beforeEach(() => {
    localStorage.setItem("prometio-pipeline-vista", "lista")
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

  it("abre filtrado por la persona de la URL", async () => {
    montar("/pipeline?ejecutivo=p-ana")
    expect(await screen.findByText("Contacto de Ana")).toBeTruthy()
    expect(screen.queryByText("Contacto de Beto")).toBeNull()
  })

  it("sin el parámetro muestra a todo el equipo", async () => {
    montar("/pipeline")
    expect(await screen.findByText("Contacto de Ana")).toBeTruthy()
    expect(screen.getByText("Contacto de Beto")).toBeTruthy()
  })

  it("un vendedor no puede usar el parámetro para filtrar", async () => {
    useAuthStore.setState((s) => ({ perfil: s.perfil ? { ...s.perfil, equipo: "ventas", rol_ventas: "vendedor" } : null }))
    montar("/pipeline?ejecutivo=p-ana")
    expect(await screen.findByText("Contacto de Ana")).toBeTruthy()
    expect(screen.getByText("Contacto de Beto")).toBeTruthy()
  })
})
