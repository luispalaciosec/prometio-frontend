import { describe, expect, it } from "vitest"

import { leerNumero, revisarBorrador } from "@/lib/etapa-borrador"
import type { EtapaPipeline } from "@/types/etapa-pipeline"

const etapa = {
  id: "a",
  codigo: "a",
  nombre: "Potencial",
  probabilidad_cierre_default_pct: 10,
  umbral_alerta_horas: 24,
  max_dias_en_etapa: 5,
} as EtapaPipeline

describe("números de una etapa", () => {
  it("lee coma o punto decimal, y miles si no hay duda", () => {
    expect(leerNumero("12,5")).toBe(12.5)
    expect(leerNumero("12.5")).toBe(12.5)
    expect(leerNumero("1.000,5")).toBe(1000.5)
    expect(leerNumero(" ")).toBeNull()
    expect(leerNumero("abc")).toBeNaN()
    expect(leerNumero("$5")).toBeNaN()
  })

  it.each(["1.000", "1,000"])("«%s» no se adivina: pide escribirlo sin duda", (texto) => {
    const { cambios, errores } = revisarBorrador(
      etapa,
      { umbral_alerta_horas: texto, max_dias_en_etapa: texto },
      [],
    )
    expect(cambios).toEqual({})
    for (const campo of ["umbral_alerta_horas", "max_dias_en_etapa"] as const) {
      expect(errores[campo]).toContain(`El número «${texto}» se puede leer de dos formas.`)
      expect(errores[campo]).toContain("1000")
    }
  })

  it.each(["1.000", "1,000", "140", "abc", ""])("en la probabilidad, «%s» no sugiere un número que tampoco vale", (texto) => {
    expect(revisarBorrador(etapa, { probabilidad_cierre_default_pct: texto }, [])).toEqual({
      cambios: {},
      errores: { probabilidad_cierre_default_pct: "Escribe un número entre 0 y 100." },
    })
  })
})
