import { render } from "@testing-library/react"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"

import { PipelineBarras } from "@/components/dashboard/DashboardCharts"

const { Pasa, ejeY } = vi.hoisted(() => ({
  Pasa: ({ children }: { children?: ReactNode }) => <>{children}</>,
  ejeY: {} as { interval?: number; tickFormatter?: (nombre: string) => string },
}))

// Recharts no dibuja sin medidas: basta con ver qué color recibe cada barra.
vi.mock("recharts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("recharts")>()),
  ResponsiveContainer: Pasa,
  BarChart: Pasa,
  Bar: Pasa,
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: (props: typeof ejeY) => {
    Object.assign(ejeY, props)
    return null
  },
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

  it.each([
    [9, "18rem"],
    [14, "28rem"],
  ])("con %i etapas mide %s y nombra todas", (cuantas, alto) => {
    const { container } = render(<PipelineBarras rows={Array.from({ length: cuantas }, (_, i) => fila(`e${i}`))} />)
    expect((container.querySelector("[style]") as HTMLElement).style.height).toBe(alto)
    expect(ejeY.interval).toBe(0)
  })

  it("acorta en el eje los nombres largos, no los de siempre", () => {
    render(<PipelineBarras rows={[fila("demo")]} />)
    expect(ejeY.tickFormatter!("Presentación inicial")).toBe("Presentación inicial")
    expect(ejeY.tickFormatter!("Diagnóstico de necesidad")).toBe("Diagnóstico de necesidad")
    expect(ejeY.tickFormatter!("Negociación con el comité de compras ok")).toBe("Negociación con el comi…")
  })
})
