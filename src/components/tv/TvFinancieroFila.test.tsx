import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { TvFinancieroFila } from "@/components/tv/TvFinancieroFila"
import type { TvFinanciero } from "@/types/tv-financiero"

const base: TvFinanciero = {
  cuenta_verificada: true,
  facturado_mes_actual: 1000,
  pendiente_por_facturar_aproximado: 200,
  cotizaciones_pendientes_aproximado: 300,
  facturacion_por_pilar: null,
}

describe("TvFinancieroFila", () => {
  it("con facturacion_por_pilar null no muestra la tarjeta de pilares ni falla", () => {
    render(<TvFinancieroFila datos={base} contificoDisponible />)
    expect(screen.queryByText("Facturación por pilar")).toBeNull()
    expect(screen.getByText("Facturado mes")).toBeTruthy()
  })

  it("con pilares muestra la tarjeta", () => {
    render(
      <TvFinancieroFila
        datos={{
          ...base,
          facturacion_por_pilar: {
            marca: 10,
            crecimiento: 0,
            transformacion: 0,
            transversal: 0,
            sin_clasificar: 0,
          },
        }}
        contificoDisponible
      />,
    )
    expect(screen.getByText("Facturación por pilar")).toBeTruthy()
  })

  it("sin datos todavía reserva la tarjeta", () => {
    render(<TvFinancieroFila datos={null} contificoDisponible />)
    expect(screen.getByText("Facturación por pilar")).toBeTruthy()
  })

  describe("sin facturación (Contífico apagado)", () => {
    const sinFacturacion = {
      cuenta_verificada: null,
      facturado_mes_actual: null,
      pendiente_por_facturar_aproximado: 200,
      cotizaciones_pendientes_aproximado: 300,
      facturacion_por_pilar: null,
      facturacion_disponible: false,
    } as unknown as TvFinanciero

    it("no muestra lo facturado ni habla de Contífico, y no falla con nulos", () => {
      render(<TvFinancieroFila datos={sinFacturacion} contificoDisponible />)
      expect(screen.queryByText("Facturado mes")).toBeNull()
      expect(screen.queryByText(/Contífico/)).toBeNull()
      expect(screen.getByText("Pendiente por facturar")).toBeTruthy()
      expect(screen.getByText("Cotizaciones pendientes")).toBeTruthy()
    })

    it("sin el campo nuevo todo se ve como hoy", () => {
      render(<TvFinancieroFila datos={base} contificoDisponible />)
      expect(screen.getByText("Facturado mes")).toBeTruthy()
      expect(screen.getByText("Sin IVA · Contífico")).toBeTruthy()
    })
  })

  describe("pilares de la empresa (facturacion_pilares)", () => {
    const pilares = ["Uno", "Dos", "Tres", "Cuatro", "Cinco", "Seis"].map((nombre, i) => ({
      clave: `p${i}`,
      nombre,
      valor: i + 1,
    }))

    it("usa sus nombres y orden, con cinco tonos que rotan y «Sin clasificar» en gris", () => {
      render(
        <TvFinancieroFila
          datos={{
            ...base,
            facturacion_pilares: [...pilares, { clave: "sin_clasificar", nombre: "Sin clasificar", valor: 1 }],
          }}
          contificoDisponible
        />,
      )
      const filas = screen.getAllByRole("listitem")
      expect(filas.map((li) => li.querySelector("span")?.textContent)).toEqual([
        "Uno", "Dos", "Tres", "Cuatro", "Cinco", "Seis", "Sin clasificar",
      ])
      const tonos = filas.map((li) => li.querySelector("[style]")!.className.match(/bg-[\w/-]+/)![0])
      expect(new Set(tonos.slice(0, 5)).size).toBe(5)
      expect(tonos[5]).toBe(tonos[0])
      expect(tonos[6]).toBe("bg-muted-foreground/60")
    })

    it("manda sobre la respuesta anterior; null oculta la tarjeta", () => {
      render(
        <TvFinancieroFila
          datos={{
            ...base,
            facturacion_por_pilar: { marca: 10, crecimiento: 0, transformacion: 0, transversal: 0, sin_clasificar: 0 },
            facturacion_pilares: null,
          }}
          contificoDisponible
        />,
      )
      expect(screen.queryByText("Facturación por pilar")).toBeNull()
    })

    it("sin el campo usa la respuesta anterior con los nombres y tonos de hoy", () => {
      render(
        <TvFinancieroFila
          datos={{
            ...base,
            facturacion_por_pilar: { marca: 10, crecimiento: 5, transformacion: 0, transversal: 1, sin_clasificar: 2 },
          }}
          contificoDisponible
        />,
      )
      const filas = screen.getAllByRole("listitem")
      expect(filas.map((li) => li.querySelector("span")?.textContent)).toEqual([
        "Marca", "Crecimiento", "Transversal", "Sin clasificar",
      ])
      expect(filas[2].querySelector("[style]")!.className).toContain("bg-warning")
    })
  })
})
