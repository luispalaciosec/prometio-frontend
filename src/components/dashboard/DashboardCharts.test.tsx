import { render } from "@testing-library/react"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"

import { PipelineBarras } from "@/components/dashboard/DashboardCharts"

const { Pasa } = vi.hoisted(() => ({ Pasa: ({ children }: { children?: ReactNode }) => <>{children}</> }))

// Recharts no dibuja sin medidas: basta con ver qué color recibe cada barra.
vi.mock("recharts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("recharts")>()),
  ResponsiveContainer: Pasa,
  BarChart: Pasa,
  Bar: Pasa,
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  Cell: ({ fill }: { fill: string }) => <i data-fill={fill} />,
}))

const fila = (etapa: string, tono?: "media" | "temprana") => ({
  etapa,
  nombre: etapa,
  orden: 1,
  cantidad: 1,
  valor_en_juego: 10,
  tono,
})

describe("PipelineBarras", () => {
  it("tono del servidor; sin él, el de siempre por código", () => {
    const { container } = render(
      <PipelineBarras
        rows={[fila("demo_hecha", "media"), fila("clasificacion"), fila("contratacion"), fila("cierre_ganado")]}
      />,
    )
    expect(Array.from(container.querySelectorAll("[data-fill]")).map((i) => i.getAttribute("data-fill"))).toEqual([
      "var(--warning)",
      "var(--primary)",
      "var(--warning)",
      "var(--success)",
    ])
  })
})
