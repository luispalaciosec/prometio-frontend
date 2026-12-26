import { beforeEach, describe, expect, it } from "vitest"

import { leerNumero, revisarBorrador, soloCambios, textoGuardado } from "@/lib/etapa-borrador"
import { PRUEBA_PERU, sinRegional, usarRegional } from "@/test/regional"
import type { EtapaPipeline } from "@/types/etapa-pipeline"

const etapa = {
  id: "a",
  codigo: "a",
  nombre: "Potencial",
  probabilidad_cierre_default_pct: 10,
  umbral_alerta_horas: 24,
  max_dias_en_etapa: 5,
} as EtapaPipeline

beforeEach(() => sinRegional())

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

describe("metas de una etapa", () => {
  const conMetas = { ...etapa, conversion_esperada_pct: 40, meta_semanal: 5 }
  const sinMetas = { ...etapa, conversion_esperada_pct: null, meta_semanal: null }

  it.each([
    ["0,5", "1", { conversion_esperada_pct: 0.5, meta_semanal: 1 }],
    ["100", "9999", { conversion_esperada_pct: 100, meta_semanal: 9999 }],
  ])("acepta %s %% y %s por semana", (pct, meta, esperado) => {
    expect(revisarBorrador(sinMetas, { conversion_esperada_pct: pct, meta_semanal: meta }, [])).toEqual({
      cambios: esperado,
      errores: {},
    })
  })

  it.each(["0", "100,5", "-1", "abc", "1.000", "33,333", "33,3333"])("conversión «%s»: fuera de límites", (texto) => {
    expect(revisarBorrador(sinMetas, { conversion_esperada_pct: texto }, [])).toEqual({
      cambios: {},
      errores: { conversion_esperada_pct: "Escribe un número mayor que 0 y hasta 100, con dos decimales como máximo, o déjalo vacío." },
    })
  })

  it.each(["0", "10000", "2,5", "-3", "abc"])("meta «%s»: fuera de límites", (texto) => {
    expect(revisarBorrador(sinMetas, { meta_semanal: texto }, [])).toEqual({
      cambios: {},
      errores: { meta_semanal: "Escribe un número entero de 1 a 9999, o déjalo vacío." },
    })
  })

  it("vaciar borra; lo mismo que ya estaba no se envía", () => {
    expect(revisarBorrador(conMetas, { conversion_esperada_pct: "", meta_semanal: " " }, []).cambios).toEqual({
      conversion_esperada_pct: null,
      meta_semanal: null,
    })
    expect(revisarBorrador(conMetas, { conversion_esperada_pct: "40,0", meta_semanal: "5" }, []).cambios).toEqual({})
    expect(revisarBorrador(sinMetas, { conversion_esperada_pct: "", meta_semanal: "" }, []).cambios).toEqual({})
  })
})

describe("un número guardado se ve con el decimal de la empresa y se vuelve a leer igual", () => {
  const CAMPOS = ["conversion_esperada_pct", "probabilidad_cierre_default_pct", "umbral_alerta_horas"] as const

  it.each([
    [12.5, "12,5", "12.5"],
    [40, "40", "40"],
    [0.125, "0,125", "0.125"],
    [33.333, "33,3330", "33.3330"], // con tres decimales se podría leer como miles
  ])("%s", (valor, conComa, conPunto) => {
    for (const campo of CAMPOS) {
      const con = { ...etapa, [campo]: valor }
      const comprobar = (texto: string) => {
        expect(textoGuardado(con, campo)).toBe(texto)
        expect(leerNumero(texto)).toBe(valor)
        expect(soloCambios(con, { [campo]: texto })).toEqual({})
      }
      sinRegional()
      comprobar(conComa)
      usarRegional(PRUEBA_PERU)
      comprobar(conPunto)
    }
  })
})
