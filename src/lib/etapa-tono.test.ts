import { render, screen } from "@testing-library/react"
import { createElement, type ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"

import { PipelineBarras } from "@/components/dashboard/DashboardCharts"
import { TvPipelineBarras } from "@/components/tv/TvPipelineBarras"

import { apiFetch } from "@/lib/api-client"
import { listEtapasPipeline } from "@/lib/config-api"
import { claseCuerpoEtapa, claseTituloEtapa, esCierre, nombreEtapa, tonoEtapa } from "@/lib/etapa-tono"

vi.mock("@/lib/api-client", () => ({ apiFetch: vi.fn() }))

const { Pasa } = vi.hoisted(() => ({ Pasa: ({ children }: { children?: ReactNode }) => children }))

vi.mock("recharts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("recharts")>()),
  ResponsiveContainer: Pasa,
  BarChart: Pasa,
  Bar: Pasa,
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  Cell: ({ fill }: { fill: string }) => createElement("i", { "data-fill": fill }),
}))

describe("etapas de la empresa", () => {
  it("tonoEtapa usa el del servidor y sin él el de siempre", () => {
    expect(tonoEtapa({ codigo: "propuesta", tono: "temprana" })).toBe("temprana")
    expect(tonoEtapa({ codigo: "propuesta" })).toBe("media")
    // Las archivadas llegan con `tono: null`.
    expect(tonoEtapa({ codigo: "cualquiera", tono: null })).toBe("temprana")
  })

  it("esCierre y nombreEtapa", () => {
    expect([esCierre("cierre_ganado"), esCierre("cierre_perdido"), esCierre("demo")]).toEqual([true, true, false])
    expect(nombreEtapa([{ codigo: "demo", nombre: "Demo" }], "demo")).toBe("Demo")
    expect(nombreEtapa([], "demo")).toBe("Sin etapa")
  })

  it("listEtapasPipeline pide las archivadas solo cuando se piden", () => {
    void listEtapasPipeline()
    void listEtapasPipeline({ archivadas: true })
    expect(vi.mocked(apiFetch).mock.calls).toEqual([
      ["/config/etapas-pipeline"],
      ["/config/etapas-pipeline?incluir_archivadas=true"],
    ])
  })
})

// Las nueve etapas originales, con un backend sin `tono`: colores de siempre en tablero, gráfico y TV.
describe.each([
  ["clasificacion", "temprana", "text-primary", "border-primary/15 bg-primary/10", "var(--primary)", "bg-primary"],
  ["descubrimiento", "temprana", "text-primary", "border-primary/15 bg-primary/10", "var(--primary)", "bg-primary"],
  ["presentacion_inicial", "temprana", "text-primary", "border-primary/15 bg-primary/10", "var(--primary)", "bg-primary"],
  ["propuesta", "media", "text-warning", "border-warning/20 bg-warning/10", "var(--warning)", "bg-warning"],
  ["evaluacion", "media", "text-warning", "border-warning/20 bg-warning/10", "var(--warning)", "bg-warning"],
  ["negociacion", "media", "text-warning", "border-warning/20 bg-warning/10", "var(--warning)", "bg-warning"],
  ["contratacion", "media", "text-warning", "border-warning/20 bg-warning/10", "var(--warning)", "bg-warning"],
  ["cierre_ganado", "ganado", "text-success", "border-success/20 bg-success/10", "var(--success)", null],
  ["cierre_perdido", "perdido", "text-destructive", "border-destructive/20 bg-destructive/10", "var(--destructive)", null],
] as const)("etapa original %s", (codigo, tono, titulo, cuerpo, grafico, tv) => {
  const fila = { etapa: codigo, nombre: codigo, orden: 1, cantidad: 1, valor_en_juego: 10 }

  it("tablero", () => {
    expect(tonoEtapa({ codigo })).toBe(tono)
    expect(claseTituloEtapa({ codigo })).toBe(titulo)
    expect(claseCuerpoEtapa({ codigo }, false)).toBe(`border ${cuerpo}`)
  })

  it("gráfico", () => {
    const { container } = render(createElement(PipelineBarras, { rows: [fila] }))
    expect(container.querySelector("[data-fill]")?.getAttribute("data-fill")).toBe(grafico)
  })

  it("TV", () => {
    render(createElement(TvPipelineBarras, { etapas: [fila] }))
    if (tv === null) {
      // Los cierres no se dibujan en la TV.
      expect(screen.getByText("Sin pipeline abierto.")).toBeTruthy()
    } else {
      expect(screen.getByText(codigo).closest("li")!.querySelector("[style]")!.className).toContain(tv)
    }
  })
})
