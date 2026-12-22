import { beforeEach, describe, expect, it } from "vitest"

import { leerMonto, mensajeMonto, textoEditableMonto } from "@/lib/monto-escrito"
import { PRUEBA_COLOMBIA, PRUEBA_PERU, sinRegional, usarRegional } from "@/test/regional"

beforeEach(() => sinRegional())

// Los mismos casos que `leer_monto_csv` del backend (tests/test_regional_integraciones.py).
describe("leerMonto", () => {
  it("lee los montos que no se prestan a confusión", () => {
    expect(leerMonto("1.500.000")).toEqual({ valor: 1500000, ambiguo: false })
    expect(leerMonto("1,500.50")).toEqual({ valor: 1500.5, ambiguo: false })
    expect(leerMonto("1.500,50")).toEqual({ valor: 1500.5, ambiguo: false })
    expect(leerMonto("1500,50")).toEqual({ valor: 1500.5, ambiguo: false })
    expect(leerMonto("1500.50")).toEqual({ valor: 1500.5, ambiguo: false })
    expect(leerMonto("1500")).toEqual({ valor: 1500, ambiguo: false })
    expect(leerMonto("0.500")).toEqual({ valor: 0.5, ambiguo: false })
    expect(leerMonto("1500.500")).toEqual({ valor: 1500.5, ambiguo: false })
  })

  it("un solo separador con 1 a 3 dígitos y exactamente 3 después es ambiguo, nunca se adivina", () => {
    expect(leerMonto("1.500")).toEqual({ valor: null, ambiguo: true })
    expect(leerMonto("12,500")).toEqual({ valor: null, ambiguo: true })
    expect(leerMonto("999.999")).toEqual({ valor: null, ambiguo: true })
  })

  it("ignora espacios, el signo de pesos y el símbolo de la moneda de la empresa", () => {
    expect(leerMonto(" $ 1500,50 ")).toEqual({ valor: 1500.5, ambiguo: false })
    usarRegional(PRUEBA_PERU)
    expect(leerMonto("S/1,500.50")).toEqual({ valor: 1500.5, ambiguo: false })
    expect(leerMonto("S/ 1.500")).toEqual({ valor: null, ambiguo: true })
  })

  it("acepta el signo", () => {
    expect(leerMonto("-1.500,50")).toEqual({ valor: -1500.5, ambiguo: false })
  })

  it("lo vacío o mal escrito no es un monto ni es ambiguo", () => {
    for (const texto of ["", "   ", "abc", "1.5.5", "1,50,5", "12a", "1.500,5,5", "--3"]) {
      expect(leerMonto(texto), texto).toEqual({ valor: null, ambiguo: false })
    }
  })
})

describe("mensajeMonto", () => {
  it("un monto claro o vacío no tiene mensaje", () => {
    expect(mensajeMonto("1500,50")).toBeNull()
    expect(mensajeMonto("")).toBeNull()
  })

  it("explica cómo escribir un monto ambiguo, como miles y como decimales, con el formato de la empresa", () => {
    const coma = mensajeMonto("1.500")!
    expect(coma).toContain("«1.500»")
    expect(coma).toContain("1500")
    expect(coma).toContain("1500,00")
    expect(coma).toContain("1,5")
    usarRegional(PRUEBA_PERU)
    const punto = mensajeMonto("1,500")!
    expect(punto).toContain("1500.00")
    expect(punto).toContain("1.5")
    expect(punto).not.toContain("1500,00")
    // La lectura como decimales que propone el mensaje nunca es ambigua.
    expect(mensajeMonto("999.999")).toContain("999.9990")
    expect(leerMonto("999.9990").ambiguo).toBe(false)
  })

  it("un monto mal escrito dice cómo escribirlo", () => {
    expect(mensajeMonto("abc")).toMatch(/1500,50/)
    usarRegional(PRUEBA_PERU)
    expect(mensajeMonto("abc")).toMatch(/1500\.50/)
  })
})

describe("textoEditableMonto", () => {
  it("devuelve el número como lo escribiría la empresa, sin separador de miles", () => {
    expect(textoEditableMonto(1500.5)).toBe("1500,5")
    expect(textoEditableMonto(1500)).toBe("1500")
    usarRegional(PRUEBA_PERU)
    expect(textoEditableMonto(1500.5)).toBe("1500.5")
    usarRegional(PRUEBA_COLOMBIA)
    expect(textoEditableMonto(2000000)).toBe("2000000")
  })

  it("se lee de vuelta igual", () => {
    for (const n of [0.5, 1500.5, 12.34, 7]) {
      expect(leerMonto(textoEditableMonto(n)).valor).toBe(n)
    }
  })
})

describe("leerMonto con «S/.»", () => {
  it("el punto de «S/.» es parte del símbolo, no un decimal", () => {
    usarRegional(PRUEBA_PERU)
    expect(leerMonto("S/. 1500")).toEqual({ valor: 1500, ambiguo: false })
    expect(leerMonto("S/.1500")).toEqual({ valor: 1500, ambiguo: false })
    expect(leerMonto("S/. 1,500.50")).toEqual({ valor: 1500.5, ambiguo: false })
    expect(leerMonto("-S/. 150")).toEqual({ valor: -150, ambiguo: false })
    expect(leerMonto("S/. 1,500")).toEqual({ valor: null, ambiguo: true })
    expect(leerMonto("S/ .50")).toEqual({ valor: 0.5, ambiguo: false })
  })

  it("con otro símbolo el punto no se quita", () => {
    expect(leerMonto("$.50")).toEqual({ valor: 0.5, ambiguo: false })
  })
})
