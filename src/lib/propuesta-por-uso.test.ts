import { describe, expect, it } from "vitest"

import { propuestaPorUso } from "@/lib/propuesta-por-uso"
import type { RespuestasUso } from "@/types/puesta-en-marcha"

const BASE: RespuestasUso = {
  equipo: "solo",
  cobro: ["proyecto"],
  proveedores: false,
  clientes: ["empresas"],
  origen: ["web"],
}

describe("propuestaPorUso", () => {
  it("lo mínimo no propone encender nada", () => {
    expect(propuestaPorUso(BASE)).toEqual({
      modulos: [],
      modeloCobro: "fee_fijo",
      soloYo: true,
      vendeAPersonas: false,
      resumenDiario: false,
      contratoAlGanar: false,
    })
  })

  it("cada respuesta propone lo suyo", () => {
    expect(
      propuestaPorUso({
        equipo: "equipo",
        cobro: ["mes", "unidad"],
        proveedores: true,
        clientes: ["empresas", "personas"],
        origen: ["anuncios", "linkedin", "otros"],
      }),
    ).toEqual({
      modulos: ["proveedores", "medicion_ads", "atribucion", "linkedin"],
      modeloCobro: "fee_recurrente",
      soloYo: false,
      vendeAPersonas: true,
      resumenDiario: true,
      contratoAlGanar: true,
    })
  })

  it("la forma de cobro es la primera entre proyecto, mes y unidad, sin importar en qué orden se marcaron", () => {
    expect(propuestaPorUso({ ...BASE, cobro: ["unidad", "mes", "proyecto"] }).modeloCobro).toBe("fee_fijo")
    expect(propuestaPorUso({ ...BASE, cobro: ["unidad", "mes"] }).modeloCobro).toBe("fee_recurrente")
    expect(propuestaPorUso({ ...BASE, cobro: ["unidad"] }).modeloCobro).toBe("por_unidad")
  })
})
