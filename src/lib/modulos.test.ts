import { describe, expect, it } from "vitest"

import { MODULOS, modulosDesde, moduloActivo } from "@/lib/modulos"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

const config = (extra: Partial<ConfiguracionGeneral>) => extra as ConfiguracionGeneral

describe("moduloActivo", () => {
  it("con el campo ausente (backend sin migración) el módulo está encendido", () => {
    expect(moduloActivo(config({}), "seo")).toBe(true)
    expect(moduloActivo(config({}), "contifico")).toBe(true)
  })

  it("sin configuración cargada todo está encendido", () => {
    expect(moduloActivo(null, "tv")).toBe(true)
    expect(moduloActivo(undefined, "salud")).toBe(true)
  })

  it("solo un false explícito apaga el módulo", () => {
    expect(moduloActivo(config({ modulo_tv: false }), "tv")).toBe(false)
    expect(moduloActivo(config({ modulo_tv: true }), "tv")).toBe(true)
    expect(moduloActivo(config({ modulo_tv: false }), "seo")).toBe(true)
  })

  it("lee la columna modulo_<clave> de cada módulo", () => {
    const apagada = config({ modulo_medicion_ads: false })
    expect(moduloActivo(apagada, "medicion_ads")).toBe(false)
    expect(moduloActivo(apagada, "medios")).toBe(true)
  })
})

describe("MODULOS", () => {
  it("lista las nueve claves en el orden del backend", () => {
    expect(MODULOS.map((m) => m.clave)).toEqual([
      "seo",
      "atribucion",
      "medicion_ads",
      "linkedin",
      "tv",
      "medios",
      "contifico",
      "salud",
      "proveedores",
    ])
  })
})

describe("modulosDesde", () => {
  it("arma el estado completo con lo ausente encendido", () => {
    const estado = modulosDesde(config({ modulo_linkedin: false }))
    expect(estado.linkedin).toBe(false)
    expect(Object.values(estado).filter((v) => v === false)).toHaveLength(1)
  })
})
