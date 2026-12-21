import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"

import { HistorialPreciosDialog } from "@/components/pipeline/HistorialPreciosDialog"
import { apagarModulos, sinConfigurarModulos } from "@/test/modulos"

function montar() {
  render(<HistorialPreciosDialog servicioId="s1" servicioNombre="Servicio" mapeado />)
}

describe("HistorialPreciosDialog", () => {
  beforeEach(() => sinConfigurarModulos())

  it("con Contífico encendido ofrece el histórico de precios", () => {
    montar()
    expect(screen.getByRole("button", { name: "Ver histórico de precios" })).toBeTruthy()
  })

  it("con Contífico apagado no ofrece nada (y no se pide /historial-precios)", () => {
    apagarModulos("contifico")
    montar()
    expect(screen.queryByRole("button", { name: "Ver histórico de precios" })).toBeNull()
  })
})
