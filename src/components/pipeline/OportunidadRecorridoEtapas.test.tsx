import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { OportunidadRecorridoEtapas } from "@/components/pipeline/OportunidadRecorridoEtapas"
import { ApiError } from "@/lib/api-client"
import { listHistorialEtapas } from "@/lib/api/oportunidad"
import { formatDiasEnEtapa } from "@/lib/historial-etapas"
import type { EtapaPipeline } from "@/types/etapa-pipeline"
import type { CambioEtapa } from "@/types/historial-etapas"

vi.mock("@/lib/api/oportunidad", () => ({ listHistorialEtapas: vi.fn() }))

const etapas = [
  { codigo: "clasificacion", nombre: "Clasificación", orden: 1 },
  { codigo: "propuesta", nombre: "Propuesta", orden: 4 },
] as EtapaPipeline[]

describe("OportunidadRecorridoEtapas", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("muestra cada etapa con su nombre configurado, de dónde vino y cuántos días estuvo", async () => {
    vi.mocked(listHistorialEtapas).mockResolvedValue([
      {
        etapa_anterior: null,
        etapa_nueva: "clasificacion",
        ejecutivo_id: "p1",
        origen: "creacion",
        created_at: "2026-11-01T10:00:00-05:00",
        dias_en_etapa: 3.4,
        es_actual: false,
      },
      {
        etapa_anterior: "clasificacion",
        etapa_nueva: "propuesta",
        ejecutivo_id: "p1",
        origen: "cambio",
        created_at: "2026-11-04T10:00:00-05:00",
        dias_en_etapa: 0.4,
        es_actual: true,
      },
    ])
    render(<OportunidadRecorridoEtapas oportunidadId="o1" etapaActual="propuesta" etapas={etapas} />)

    expect(await screen.findByText("Propuesta")).toBeTruthy()
    expect(screen.getByText(/Creada en esta etapa/).textContent).toContain("3 días")
    expect(screen.getByText(/Desde Clasificación/).textContent).toContain("lleva menos de un día")
    expect(screen.getByText("Actual")).toBeTruthy()
  })

  it("en la carga inicial aclara que la fecha no es la de entrada y da los días como mínimo", async () => {
    vi.mocked(listHistorialEtapas).mockResolvedValue([
      {
        etapa_anterior: null,
        etapa_nueva: "propuesta",
        ejecutivo_id: null,
        origen: "carga_inicial",
        created_at: "2026-06-01T00:00:00-05:00",
        dias_en_etapa: 45.9,
        es_actual: true,
      },
    ])
    render(<OportunidadRecorridoEtapas oportunidadId="o1" etapaActual="propuesta" etapas={etapas} />)
    const detalle = await screen.findByText(/al cargar los datos/)
    expect(detalle.textContent).toContain("no se sabe cuándo entró")
    expect(detalle.textContent).toContain("al menos 45 días")
  })

  const paso = (extra: Partial<CambioEtapa>): CambioEtapa => ({
    etapa_anterior: null,
    etapa_nueva: "clasificacion",
    ejecutivo_id: "p1",
    origen: "cambio",
    created_at: "2026-11-01T10:00:00-05:00",
    dias_en_etapa: 1,
    es_actual: false,
    ...extra,
  })

  it("un proceso reorganizado no se lee como avance ni cuenta los días dos veces", async () => {
    vi.mocked(listHistorialEtapas).mockResolvedValue([
      paso({ etapa_nueva: "vieja", nombre_etapa: "Demo vieja", origen: "creacion", dias_en_etapa: 4 }),
      paso({
        etapa_anterior: "vieja",
        etapa_nueva: "propuesta",
        nombre_etapa: "Propuesta",
        reorganizacion: true,
        dias_en_etapa: 12,
        es_actual: true,
      }),
    ])
    render(<OportunidadRecorridoEtapas oportunidadId="o1" etapaActual="propuesta" etapas={etapas} />)

    const detalle = await screen.findByText(/Se reorganizó el proceso/)
    expect(detalle.textContent).toContain("venía de Demo vieja")
    expect(detalle.textContent).toContain("lleva 12 días sin cambiar de etapa")
    expect(screen.queryByText(/Desde Demo vieja/)).toBeNull()
    expect(screen.getByText(/Creada en esta etapa/).textContent).not.toContain("días")
  })

  it("tras una carga inicial, los días de la reorganización siguen siendo un mínimo", async () => {
    vi.mocked(listHistorialEtapas).mockResolvedValue([
      paso({ origen: "carga_inicial", dias_en_etapa: 4 }),
      paso({ etapa_nueva: "propuesta", reorganizacion: true, dias_minimo: true, dias_en_etapa: 12.5, es_actual: true }),
    ])
    render(<OportunidadRecorridoEtapas oportunidadId="o1" etapaActual="propuesta" etapas={etapas} />)
    expect((await screen.findByText(/Se reorganizó/)).textContent).toContain("al menos 12 días")
    expect(screen.getByText(/al cargar los datos/).textContent).not.toContain("al menos")
  })

  it("`dias_minimo` del servidor manda; sin el campo, solo la carga inicial es un mínimo", async () => {
    vi.mocked(listHistorialEtapas).mockResolvedValue([
      paso({ dias_minimo: true, dias_en_etapa: 3.5 }),
      paso({ etapa_nueva: "propuesta", dias_en_etapa: 5.5, es_actual: true }),
    ])
    render(<OportunidadRecorridoEtapas oportunidadId="o1" etapaActual="propuesta" etapas={etapas} />)
    const [primera, segunda] = await screen.findAllByRole("listitem")
    expect(primera.textContent).toContain("al menos 3 días")
    expect(segunda.textContent).not.toContain("al menos")
  })

  it("sin nombre ni catálogo no muestra el código interno", async () => {
    vi.mocked(listHistorialEtapas).mockResolvedValue([paso({ etapa_nueva: "codigo_raro" })])
    render(<OportunidadRecorridoEtapas oportunidadId="o1" etapaActual="propuesta" etapas={etapas} />)
    expect(await screen.findByText("Sin etapa")).toBeTruthy()
    expect(screen.queryByText("codigo_raro")).toBeNull()
  })

  it("sin recorrido muestra el estado vacío", async () => {
    vi.mocked(listHistorialEtapas).mockResolvedValue([])
    render(<OportunidadRecorridoEtapas oportunidadId="o1" etapaActual="propuesta" etapas={etapas} />)
    expect(await screen.findByText("Sin recorrido registrado")).toBeTruthy()
  })

  it("si el servidor lo niega muestra su motivo y permite reintentar", async () => {
    vi.mocked(listHistorialEtapas)
      .mockRejectedValueOnce(new ApiError(403, "Sin acceso a esta oportunidad"))
      .mockResolvedValueOnce([])
    render(<OportunidadRecorridoEtapas oportunidadId="o1" etapaActual="propuesta" etapas={etapas} />)
    expect(await screen.findByText("Sin acceso a esta oportunidad")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
    expect(await screen.findByText("Sin recorrido registrado")).toBeTruthy()
  })
})

describe("formatDiasEnEtapa", () => {
  it("redondea los días exactos y usa piso en los aproximados", () => {
    expect(formatDiasEnEtapa(0.2)).toBe("menos de un día")
    expect(formatDiasEnEtapa(1.4)).toBe("1 día")
    expect(formatDiasEnEtapa(2.6)).toBe("3 días")
    expect(formatDiasEnEtapa(2.6, true)).toBe("al menos 2 días")
    expect(formatDiasEnEtapa(0.5, true)).toBe("al menos unas horas")
  })
})
