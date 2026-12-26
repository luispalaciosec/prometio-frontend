import { beforeEach, describe, expect, it } from "vitest"

import { formatRangoDias } from "@/lib/datetime-local"
import { diferencia, porcentaje, textoDias, textoMeta } from "@/lib/embudo-textos"
import { diaEmpresa } from "@/lib/regional"
import { sinRegional } from "@/test/regional"

beforeEach(() => sinRegional())

describe("textos del embudo", () => {
  it("la diferencia va con palabras", () => {
    expect([diferencia(3, 5), diferencia(5, 3), diferencia(2, 2)]).toEqual(["2 menos", "2 más", "igual"])
  })

  it("la meta dice cuánto falta, en presente o en pasado, o que se cumplió", () => {
    expect(textoMeta(9, 10, true)).toBe("Falta 1 para la meta de 10")
    expect(textoMeta(8, 10, true)).toBe("Faltan 2 para la meta de 10")
    expect(textoMeta(9, 10, false)).toBe("Faltó 1 para la meta de 10")
    expect(textoMeta(8, 10, false)).toBe("Faltaron 2 para la meta de 10")
    expect(textoMeta(12, 10, true)).toBe("Meta de 10 cumplida")
  })

  it("los porcentajes y los días no inventan decimales", () => {
    expect([porcentaje(60), porcentaje(47.6)]).toEqual(["60%", "47,6%"])
    expect([textoDias(0.4), textoDias(1), textoDias(2.5)]).toEqual(["Menos de 1 día", "1 día", "2,5 días"])
  })
})

describe("fechas del embudo", () => {
  it("un instante cae en el día de la empresa, no en el de UTC", () => {
    expect(diaEmpresa("2026-12-13T03:00:00+00:00")).toBe("2026-12-12")
  })

  it("la semana se escribe sin repetir mes ni año", () => {
    const rango = (a: string, b: string) => formatRangoDias(a, b).replace(/\s/g, " ")
    expect(rango("2026-12-14", "2026-12-20")).toBe("14–20 de diciembre de 2026")
    expect(rango("2026-11-30", "2026-12-06")).toMatch(/^30 de noviembre – 6 de diciembre/)
  })
})
