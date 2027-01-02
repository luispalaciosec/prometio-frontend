import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  fechaEmpresa,
  formatMoney,
  formatMoneyCorto,
  formatNumero,
  anchoEjeMonto,
  formatPorcentaje,
  hoyEmpresa,
  instanteEmpresa,
  localeEmpresa,
  mesActualEmpresa,
  rangoDatetimeEmpresa,
  regionalDesde,
} from "@/lib/regional"
import { ECUADOR } from "@/lib/regional-store"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"
import {
  PRUEBA_CHILE,
  PRUEBA_COLOMBIA,
  PRUEBA_ESPANA,
  PRUEBA_JAPON,
  PRUEBA_PERU,
  sinRegional,
  usarRegional,
} from "@/test/regional"

beforeEach(() => {
  sinRegional()
})

afterEach(() => {
  vi.useRealTimers()
  sinRegional()
})

describe("regionalDesde", () => {
  it("una configuración sin las columnas, o sin fila, es Ecuador", () => {
    expect(regionalDesde({} as ConfiguracionGeneral)).toEqual(ECUADOR)
    expect(regionalDesde(null)).toEqual(ECUADOR)
    expect(regionalDesde(undefined)).toEqual(ECUADOR)
  })

  it("toma los ocho datos cuando vienen", () => {
    const config = { ...PRUEBA_COLOMBIA, moneda_editable: false } as unknown as ConfiguracionGeneral
    expect(regionalDesde(config)).toEqual(PRUEBA_COLOMBIA)
  })

  it("un dato que falta, o no es válido, cae al de Ecuador campo por campo", () => {
    const config = {
      pais: "PE",
      pais_nombre: "Perú",
      moneda: "PEN",
      zona_horaria: "Mundo/Inventado",
      formato_numeros: "tilde",
      nombre_impuesto: "  ",
    } as unknown as ConfiguracionGeneral
    expect(regionalDesde(config)).toEqual({
      ...ECUADOR,
      pais: "PE",
      pais_nombre: "Perú",
      moneda: "PEN",
    })
  })
})

describe("formatMoney", () => {
  it("con Ecuador es idéntico al formato de siempre en valores normales", () => {
    const antes = new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" })
    for (const valor of [0, 1234.5, 1000000]) {
      expect(formatMoney(valor)).toBe(antes.format(valor))
    }
    expect(formatMoney(1234.5)).toBe("$1.234,50")
    expect(formatMoney(null as unknown as number)).toBe(antes.format(null as unknown as number))
    expect(formatMoney(undefined as unknown as number)).toBe(antes.format(undefined as unknown as number))
    expect(formatMoney(Number.NaN)).toBe(antes.format(Number.NaN))
  })

  it("signo, símbolo pegado y número", () => {
    expect(formatMoney(-20)).toBe("-$20,00")
    expect(formatMoney(1234.56)).toBe("$1.234,56")
    expect(formatMoney(-1234.56)).toBe("-$1.234,56")
    expect(formatMoney(1234567.891)).toBe("$1.234.567,89")
  })

  it("redondea la mitad hacia arriba, como el backend", () => {
    expect(formatMoney(1234.565)).toBe("$1.234,57")
    expect(formatMoney(0.005)).toBe("$0,01")
    expect(formatMoney(1.005)).toBe("$1,01")
    expect(formatMoney(-1.005)).toBe("-$1,01")
    expect(formatMoney(-0.001)).toBe("$0,00") // no existe el «-$0,00»
    expect(formatMoney(1e-7)).toBe("$0,00")
    expect(formatMoney(1e21)).toBe("$1.000.000.000.000.000.000.000,00")
  })

  it("usa los separadores, el símbolo y los decimales de la empresa, no los del navegador", () => {
    usarRegional(PRUEBA_PERU)
    expect(formatMoney(1234.56)).toBe("S/1,234.56")
    usarRegional(PRUEBA_COLOMBIA)
    expect(formatMoney(1234.56)).toBe("$1.235")
    expect(formatMoney(-1234.56)).toBe("-$1.235")
    usarRegional(PRUEBA_CHILE)
    expect(formatMoney(1234.56)).toBe("$1.235")
    usarRegional(PRUEBA_ESPANA)
    expect(formatMoney(1234.56)).toBe("€1.234,56")
    usarRegional(PRUEBA_JAPON)
    expect(formatMoney(1234)).toBe("JPY1.234,00")
  })

  it("acepta la empresa por parámetro", () => {
    expect(formatMoney(1234.56, PRUEBA_PERU)).toBe("S/1,234.56")
  })
})

describe("valores que llegan como texto numérico", () => {
  it("se leen como números, como siempre; el texto que no es número da NaN", () => {
    expect(formatMoney("1234.56" as unknown as number)).toBe("$1.234,56")
    expect(formatMoney("-20" as unknown as number)).toBe("-$20,00")
    expect(formatNumero("1500" as unknown as number)).toBe("1.500")
    expect(formatMoneyCorto("12000" as unknown as number)).toBe("$12k")
    expect(formatMoney("abc" as unknown as number)).toBe("$NaN")
  })
})

describe("formatMoneyCorto", () => {
  it("los miles redondeados que llegan a mil se agrupan, no dan «1000k»", () => {
    expect(formatMoneyCorto(999400)).toBe("$999k")
    expect(formatMoneyCorto(999600)).toBe("$1M")
  })

  it("desde un millón usa M con un decimal como máximo, en el formato de la empresa", () => {
    expect(formatMoneyCorto(1200000)).toBe("$1,2M")
    expect(formatMoneyCorto(1000000)).toBe("$1M")
    expect(formatMoneyCorto(10000000)).toBe("$10M")
    expect(formatMoneyCorto(1250000000)).toBe("$1.250M")
    expect(formatMoneyCorto(-2500000)).toBe("-$2,5M")
    usarRegional(PRUEBA_PERU)
    expect(formatMoneyCorto(1200000)).toBe("S/1.2M")
    expect(formatMoneyCorto(1250000000)).toBe("S/1,250M")
  })

  it("miles abreviados con el símbolo de la empresa", () => {
    expect(formatMoneyCorto(12000)).toBe("$12k")
    expect(formatMoneyCorto(1499)).toBe("$1k")
    expect(formatMoneyCorto(999)).toBe("$999")
    expect(formatMoneyCorto(-12000)).toBe("-$12k")
    usarRegional(PRUEBA_PERU)
    expect(formatMoneyCorto(12000)).toBe("S/12k")
  })
})

describe("formatNumero", () => {
  it("separadores de la empresa y decimales fijos", () => {
    expect(formatNumero(1234.5, 2)).toBe("1.234,50")
    expect(formatNumero(1234.5, 0)).toBe("1.235")
    expect(formatNumero(-1234.5, 1)).toBe("-1.234,5")
    usarRegional(PRUEBA_PERU)
    expect(formatNumero(1234.5, 2)).toBe("1,234.50")
  })

  it("sin decimales pedidos, los que tenga el número", () => {
    expect(formatNumero(1500)).toBe("1.500")
    expect(formatNumero(3.5)).toBe("3,5")
    expect(formatNumero(12)).toBe("12")
    usarRegional(PRUEBA_PERU)
    expect(formatNumero(1234567.25)).toBe("1,234,567.25")
  })
})

describe("hoy y mes en la hora de la empresa", () => {
  it("a las 04:30 UTC todavía es el día anterior en Ecuador y ya es el mismo en Madrid", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-01T04:30:00Z"))
    expect(hoyEmpresa()).toBe("2026-11-30")
    expect(mesActualEmpresa()).toBe("2026-11")
    usarRegional(PRUEBA_ESPANA)
    expect(hoyEmpresa()).toBe("2026-12-01")
    expect(mesActualEmpresa()).toBe("2026-12")
  })

  it("fechaEmpresa cuenta días de calendario hacia atrás desde hoy", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-01T04:30:00Z"))
    expect(fechaEmpresa()).toBe("2026-11-30")
    expect(fechaEmpresa(0)).toBe("2026-11-30")
    expect(fechaEmpresa(30)).toBe("2026-10-31")
    expect(fechaEmpresa(89)).toBe("2026-09-02")
    usarRegional(PRUEBA_ESPANA)
    expect(fechaEmpresa(1)).toBe("2026-11-30")
  })

  it("acepta la empresa por parámetro", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-01T04:30:00Z"))
    expect(hoyEmpresa(PRUEBA_ESPANA)).toBe("2026-12-01")
  })
})

describe("instanteEmpresa", () => {
  it("un día y una hora de la empresa, con su desfase", () => {
    usarRegional(PRUEBA_JAPON)
    expect(instanteEmpresa("2026-03-11", "00:30")).toBe("2026-03-11T00:30:00+09:00")
  })

  it("una hora que el cambio de horario salta pasa a la que sigue", () => {
    usarRegional(PRUEBA_ESPANA)
    expect(instanteEmpresa("2026-03-29", "02:30")).toBe("2026-03-29T03:30:00+02:00")
    expect(instanteEmpresa("2026-03-29", "10:00")).toBe("2026-03-29T10:00:00+02:00")
    expect(instanteEmpresa("2026-03-28", "10:00")).toBe("2026-03-28T10:00:00+01:00")
  })
})

describe("rangoDatetimeEmpresa", () => {
  it("con Ecuador es igual que antes", () => {
    expect(rangoDatetimeEmpresa("2026-12-01", "2026-12-31")).toEqual({
      desde: "2026-12-01T00:00:00-05:00",
      hasta: "2026-12-31T23:59:59.999-05:00",
    })
  })

  it("el día empieza en el primer instante válido, también cuando no existe la medianoche", () => {
    usarRegional(PRUEBA_CHILE)
    // Santiago adelanta el reloj a las 24:00 del 5 de septiembre: el día 6 empieza a la 01:00 local (04:00 UTC).
    const { desde } = rangoDatetimeEmpresa("2026-09-06", "2026-09-06")
    expect(new Date(desde).toISOString()).toBe("2026-09-06T04:00:00.000Z")
  })

  it("el fin incluye el último milisegundo y empalma con el día siguiente", () => {
    usarRegional(PRUEBA_CHILE)
    const dia5 = rangoDatetimeEmpresa("2026-09-05", "2026-09-05")
    const dia6 = rangoDatetimeEmpresa("2026-09-06", "2026-09-06")
    expect(new Date(dia5.hasta).toISOString()).toBe("2026-09-06T03:59:59.999Z")
    expect(new Date(dia5.hasta).getTime() + 1).toBe(new Date(dia6.desde).getTime())
  })

  it("en zonas al este de UTC el día empieza antes de la medianoche UTC", () => {
    usarRegional(PRUEBA_ESPANA)
    const { desde, hasta } = rangoDatetimeEmpresa("2026-12-01", "2026-12-31")
    expect(new Date(desde).toISOString()).toBe("2026-11-30T23:00:00.000Z")
    expect(new Date(hasta).toISOString()).toBe("2026-12-31T22:59:59.999Z")
    usarRegional({ ...PRUEBA_ESPANA, zona_horaria: "Pacific/Auckland" })
    expect(new Date(rangoDatetimeEmpresa("2026-12-01", "2026-12-01").desde).toISOString()).toBe(
      "2026-11-30T11:00:00.000Z",
    )
  })

  it("acepta la empresa por parámetro", () => {
    const { desde } = rangoDatetimeEmpresa("2026-12-01", "2026-12-01", PRUEBA_ESPANA)
    expect(new Date(desde).toISOString()).toBe("2026-11-30T23:00:00.000Z")
  })
})

describe("localeEmpresa", () => {
  it("es el español del país de la empresa", () => {
    expect(localeEmpresa()).toBe("es-EC")
    expect(localeEmpresa(PRUEBA_COLOMBIA)).toBe("es-CO")
    expect(localeEmpresa(PRUEBA_ESPANA)).toBe("es-ES")
    expect(localeEmpresa(PRUEBA_JAPON)).toBe("es")
  })

  // Los países del catálogo del backend (app/core/paises.py), igual que el PDF: día y luego mes.
  it.each(["EC", "CO", "PE", "MX", "CL", "AR", "PA", "ES", "US"])("%s escribe el día antes que el mes", (pais) => {
    const fecha = new Date(2026, 11, 25).toLocaleDateString(localeEmpresa({ ...ECUADOR, pais }), {
      dateStyle: "short",
    })
    expect(fecha).toMatch(/^25\D12\D/)
  })
})

describe("formatPorcentaje", () => {
  it("usa los separadores de la empresa y los decimales que se pidan", () => {
    expect(formatPorcentaje(100, 1)).toBe("100,0%")
    expect(formatPorcentaje(22.5, 1)).toBe("22,5%")
    expect(formatPorcentaje(22.5, 0)).toBe("23%")
    usarRegional(PRUEBA_PERU)
    expect(formatPorcentaje(22.5, 1)).toBe("22.5%")
  })
})

describe("anchoEjeMonto", () => {
  it("da a un eje de montos el ancho de su etiqueta más larga", () => {
    expect(anchoEjeMonto([900])).toBeGreaterThanOrEqual(40)
    expect(anchoEjeMonto([1250000000])).toBeGreaterThan(anchoEjeMonto([12000]))
    // «$1.250M» (8 caracteres) cabe en 11 px de fuente
    expect(anchoEjeMonto([1250000000])).toBeGreaterThanOrEqual(8 * 6 + 8)
    expect(anchoEjeMonto([])).toBeGreaterThanOrEqual(40)
  })
})
