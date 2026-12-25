import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { TvPipelineBarras } from "@/components/tv/TvPipelineBarras"

const fila = (etapa: string, nombre: string, tono?: "media") => ({
  etapa,
  nombre,
  orden: 1,
  cantidad: 1,
  valor_en_juego: 10,
  tono,
})

const barra = (nombre: string) => screen.getByText(nombre).closest("li")!.querySelector("[style]")!.className

describe("TvPipelineBarras", () => {
  it("tono del servidor; sin él, el de siempre por código", () => {
    render(
      <TvPipelineBarras
        etapas={[fila("demo_hecha", "Demo hecha", "media"), fila("propuesta", "Propuesta"), fila("clasificacion", "Clasificación")]}
      />,
    )
    expect(barra("Demo hecha")).toContain("bg-warning")
    expect(barra("Propuesta")).toContain("bg-warning")
    expect(barra("Clasificación")).toContain("bg-primary")
  })
})
