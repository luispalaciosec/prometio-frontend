import { act, fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { listOportunidades, reasignarOportunidad } from "@/lib/api/oportunidad"
import { listPerfilesElegiblesEjecutivo } from "@/lib/api/perfiles"
import { listCamposOportunidad } from "@/lib/api/requisitos"
import { getConfiguracionGeneral, listEtapasPipeline } from "@/lib/config-api"
import { PipelinePage } from "@/pages/PipelinePage"
import { useAuthStore } from "@/store/auth-store"
import { elegirOpcion } from "@/test/mover"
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
  reasignarOportunidad: vi.fn(),
}))
const exportar = vi.hoisted(() => ({ props: null as unknown }))
vi.mock("@/components/exportar/ExportarBoton", () => ({
  ExportarBoton: (props: unknown) => {
    exportar.props = props
    return null
  },
}))
vi.mock("@/lib/api/requisitos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/requisitos")>()),
  listCamposOportunidad: vi.fn(),
}))
vi.mock("@/lib/api/alerta", () => ({ listAlertas: vi.fn().mockResolvedValue([]) }))
vi.mock("@/lib/api/perfiles", () => ({ listPerfilesElegiblesEjecutivo: vi.fn().mockResolvedValue([]) }))
vi.mock("@/lib/config-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/config-api")>()),
  getConfiguracionGeneral: vi.fn().mockResolvedValue(null),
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

const comoAdmin = () => {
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
}

describe("PipelinePage: ?ejecutivo= en la URL", () => {
  beforeEach(comoAdmin)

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

describe("PipelinePage: filtro «Sin contrato»", () => {
  beforeEach(comoAdmin)
  const ana = () => oportunidad("o1", "Contacto de Ana", "p-ana", "Ana Vendedora")
  const beto = () => oportunidad("o2", "Contacto de Beto", "p-beto", "Beto Vendedor")
  const filtro = () => screen.queryByRole("button", { name: "Sin contrato" })

  it("con una venta pendiente aparece y deja solo esas", async () => {
    vi.mocked(listOportunidades).mockResolvedValueOnce([{ ...ana(), contrato_pendiente: true }, beto()])
    montar("/pipeline")
    await screen.findByText("Contacto de Beto")
    fireEvent.click(filtro()!)
    expect(filtro()!.getAttribute("aria-pressed")).toBe("true")
    expect(screen.getByText("Contacto de Ana")).toBeTruthy()
    expect(screen.queryByText("Contacto de Beto")).toBeNull()
    fireEvent.click(filtro()!)
    expect(screen.getByText("Contacto de Beto")).toBeTruthy()
  })

  it("sin ventas pendientes ni la regla encendida no aparece", async () => {
    montar("/pipeline")
    await screen.findByText("Contacto de Ana")
    expect(filtro()).toBeNull()
  })

  it("con la regla encendida aparece aunque no haya ninguna", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValueOnce({ contrato_al_ganar: true } as never)
    montar("/pipeline")
    await screen.findByText("Contacto de Ana")
    fireEvent.click(filtro()!)
    expect(screen.getByText("Nada coincide")).toBeTruthy()
    expect(filtro()).not.toBeNull()
  })
})

describe("PipelinePage: «Sin contrato» en el tablero y al exportar", () => {
  beforeEach(comoAdmin)

  it("el tablero muestra también las ganadas antiguas", async () => {
    localStorage.setItem("prometio-pipeline-vista", "tablero")
    vi.mocked(listEtapasPipeline).mockResolvedValueOnce([
      { id: "g", codigo: "cierre_ganado", nombre: "Cliente", orden: 90 },
    ] as never)
    vi.mocked(listOportunidades).mockResolvedValueOnce([
      {
        ...oportunidad("o1", "Contacto de Ana", "p-ana", "Ana Vendedora"),
        etapa: "cierre_ganado",
        fecha_cierre: "2020-01-01T00:00:00Z",
        contrato_pendiente: true,
      },
    ])
    montar("/pipeline")
    fireEvent.click(await screen.findByRole("button", { name: "Sin contrato" }))
    expect(screen.getByText("Contacto de Ana")).toBeTruthy()
    expect(screen.queryByText(/últimos/)).toBeNull()
  })

  it("exporta las ganadas y avisa que va sin ese filtro", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValueOnce({ contrato_al_ganar: true } as never)
    montar("/pipeline")
    fireEvent.click(await screen.findByRole("button", { name: "Sin contrato" }))
    expect(exportar.props).toMatchObject({
      filtrosIniciales: { etapa: "cierre_ganado" },
      filtroSinExportar: "Sin contrato",
    })
  })
})

describe("PipelinePage: reasignar", () => {
  it("al terminar recarga el alcance que se ve ahora, no el del momento del clic", async () => {
    comoAdmin()
    vi.mocked(listPerfilesElegiblesEjecutivo).mockResolvedValue([
      { id: "p-beto", nombre_completo: "Beto Vendedor" },
    ] as never)
    let llega!: () => void
    vi.mocked(reasignarOportunidad).mockReturnValue(new Promise((r) => (llega = () => r({} as never))))
    montar("/pipeline")
    await screen.findByText("Contacto de Ana")
    fireEvent.keyDown(screen.getAllByRole("button", { name: "Acciones de la oportunidad" })[0], { key: "Enter" })
    fireEvent.click(await screen.findByRole("menuitem", { name: "Reasignar" }))
    await screen.findByRole("dialog")
    await elegirOpcion("Ejecutivo", "Beto Vendedor")
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }))
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Lo mío", hidden: true })))
    await act(async () => llega())
    expect(vi.mocked(listOportunidades).mock.lastCall![0].scope).toBe("mio")
  })
})

describe("PipelinePage: buscar con ventas a personas", () => {
  beforeEach(comoAdmin)
  const buscar = (texto: string) => fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: texto } })

  it("no falla sin empresa ni nombre, y encuentra por la persona y por la empresa", async () => {
    vi.mocked(listOportunidades).mockResolvedValueOnce([
      { ...oportunidad("o1", "Ana Ruiz", "p-ana", "Ana Vendedora"), empresa_id: null, empresa: null },
      oportunidad("o2", "Beto Paz", "p-beto", "Beto Vendedor"),
    ])
    montar("/pipeline")
    await screen.findByText("Ana Ruiz")
    buscar("empresa o2")
    expect(screen.getByText("Beto Paz")).toBeTruthy()
    expect(screen.queryByText("Ana Ruiz")).toBeNull()
    buscar("ruiz")
    expect(screen.getByText("Ana Ruiz")).toBeTruthy()
    expect(screen.queryByText("Beto Paz")).toBeNull()
  })
})

describe("lo que le falta a cada venta", () => {
  const conDatos = (nivel_datos: string) =>
    vi.mocked(listEtapasPipeline).mockResolvedValueOnce([
      { codigo: "clasificacion", nombre: "Clasificación", orden: 1, nivel_datos, datos_obligatorios: ["campo:decide"] },
    ] as never)
  const abrir = () => {
    comoAdmin()
    localStorage.setItem("prometio-pipeline-vista", "tablero")
    vi.mocked(listCamposOportunidad).mockReset().mockResolvedValue([{ id: "1", clave: "decide", etiqueta: "quién decide", tipo: "texto", opciones: [], orden: 1, activo: true }])
    montar("/pipeline")
  }

  it("lo dice en cada tarjeta con una sola lectura de los nombres", async () => {
    conDatos("avisa")
    abrir()
    expect(await screen.findAllByText("Falta: quién decide")).toHaveLength(2)
    expect(listCamposOportunidad).toHaveBeenCalledTimes(1)
  })

  it("si ninguna etapa pide datos no consulta nada", async () => {
    conDatos("no")
    abrir()
    await screen.findByText("Contacto de Ana")
    expect(listCamposOportunidad).not.toHaveBeenCalled()
  })
})
