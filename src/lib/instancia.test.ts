import { describe, expect, it } from "vitest"

import { usaPilares } from "@/lib/instancia"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

const base: ConfiguracionGeneral = {
  id: "c1",
  organizacion_id: "o1",
  margen_agencia_default_pct: 30,
  comision_agencia_default_min_pct: 13,
  comision_agencia_default_max_pct: 20,
  umbral_descuento_aprobacion_pct: 10,
  multiplicador_escalamiento_supervisor: 2,
  tasa_impuesto_pct: 15,
  horas_laborales_mes: 160,
  resend_dashboard_url: "https://resend.com",
}

describe("usaPilares", () => {
  it("es true sin configuración cargada", () => {
    expect(usaPilares(undefined)).toBe(true)
    expect(usaPilares(null)).toBe(true)
  })
  it("es true si el campo no viene (migración sin aplicar)", () => {
    expect(usaPilares({ ...base })).toBe(true)
  })
  it("es false solo cuando es explícitamente false", () => {
    expect(usaPilares({ ...base, usa_pilares: false })).toBe(false)
    expect(usaPilares({ ...base, usa_pilares: true })).toBe(true)
  })
})
