import { describe, expect, it } from "vitest"

import { cantidadConUnidad } from "@/lib/cantidad-unidad"
import { PRUEBA_COLOMBIA, PRUEBA_PERU } from "@/test/regional"

describe("cantidadConUnidad (los mismos casos que cantidad_con_unidad del backend)", () => {
  it.each([
    [1, "licencia", "licencias", "1 licencia"],
    [3, "licencia", "licencias", "3 licencias"],
    [0, "licencia", "licencias", "0 licencias"],
    [1.5, "hora de uso", "horas de uso", "1,5 horas de uso"],
    [1200, "licencia", "licencias", "1.200 licencias"],
    [0.125, "hora de uso", "horas de uso", "0,125 horas de uso"],
  ])("%s %s → %s", (cantidad, unidad, plural, esperado) => {
    expect(cantidadConUnidad(cantidad, unidad, plural, PRUEBA_COLOMBIA)).toBe(esperado)
  })

  it("usa los separadores de la empresa", () => {
    expect(cantidadConUnidad(1.5, "hora de uso", "horas de uso", PRUEBA_PERU)).toBe("1.5 horas de uso")
    expect(cantidadConUnidad(1200, "licencia", "licencias", PRUEBA_PERU)).toBe("1,200 licencias")
  })

  it("sin unidad, el número tal como se veía", () => {
    expect(cantidadConUnidad(3, null, null)).toBe("3")
    expect(cantidadConUnidad(1200, undefined, undefined)).toBe("1200")
    expect(cantidadConUnidad(1.5, "", "")).toBe("1.5")
    expect(cantidadConUnidad(3, "licencia", null)).toBe("3")
  })
})
