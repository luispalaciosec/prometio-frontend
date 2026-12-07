import { describe, expect, it } from "vitest"

import { avisoDesactivacion, avisoReasignacion } from "@/lib/reasignacion-mensajes"

describe("avisoDesactivacion", () => {
  it("sin nada que mover", () => {
    expect(avisoDesactivacion({})).toEqual({ exito: "Usuario desactivado.", pendiente: null })
  })

  it("leads y oportunidades, con plural", () => {
    expect(avisoDesactivacion({ leads_reasignados: 3, oportunidades_reasignadas: 2 }).exito).toBe(
      "Usuario desactivado. Se reasignaron 3 leads y 2 oportunidades.",
    )
  })

  it("singular", () => {
    expect(avisoDesactivacion({ leads_reasignados: 1, oportunidades_reasignadas: 1 }).exito).toBe(
      "Usuario desactivado. Se reasignaron 1 lead y 1 oportunidad.",
    )
  })

  it("solo leads, sin oportunidades", () => {
    expect(avisoDesactivacion({ leads_reasignados: 2, oportunidades_reasignadas: 0 }).exito).toBe(
      "Usuario desactivado. Se reasignaron 2 leads.",
    )
  })

  it("avisa los leads que quedaron sin reasignar", () => {
    expect(avisoDesactivacion({ leads_sin_reasignar: 1 }).pendiente).toBe(
      "1 lead quedó sin reasignar (nadie estaba disponible). Revisalos en Leads por atender.",
    )
    expect(avisoDesactivacion({ leads_sin_reasignar: 2 }).pendiente).toContain("2 leads quedaron sin reasignar")
  })
})

describe("avisoReasignacion", () => {
  it("con oportunidad", () => {
    expect(avisoReasignacion({ responsable_nombre: "Ana", oportunidad_reasignada: true })).toBe(
      "Lead y su oportunidad reasignados a Ana.",
    )
  })

  it("sin oportunidad, o sin el campo (backend anterior)", () => {
    expect(avisoReasignacion({ responsable_nombre: "Ana", oportunidad_reasignada: false })).toBe("Lead reasignado a Ana.")
    expect(avisoReasignacion({ responsable_nombre: null })).toBe("Lead reasignado a la persona elegida.")
  })
})
