import { describe, expect, it } from "vitest"

import { tituloSeccion } from "@/lib/documento-alcance-draft"

describe("tituloSeccion", () => {
  it("«Por qué» lleva el nombre de la organización", () => {
    expect(tituloSeccion("por_que_nosotros_texto", "Stackio")).toBe("Por qué Stackio")
  })

  it("sin nombre cae a «Por qué nosotros»", () => {
    expect(tituloSeccion("por_que_nosotros_texto", null)).toBe("Por qué nosotros")
    expect(tituloSeccion("por_que_nosotros_texto", "  ")).toBe("Por qué nosotros")
  })

  it("las demás secciones no cambian", () => {
    expect(tituloSeccion("objetivo", "Stackio")).toBe("Objetivo")
  })
})
