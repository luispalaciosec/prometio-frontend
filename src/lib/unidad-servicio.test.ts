import { describe, expect, it } from "vitest"

import { sugerirPlural } from "@/lib/unidad-servicio"

describe("sugerirPlural", () => {
  it.each([
    ["licencia", "licencias"],
    ["sesión", "sesiones"],
    ["mes", "meses"],
    ["análisis", "análisis"],
    ["vez", "veces"],
    ["usuario activo", "usuarios activos"],
    ["hora de uso", "horas de uso"],
    ["", ""],
  ])("%s → %s", (unidad, plural) => {
    expect(sugerirPlural(unidad)).toBe(plural)
  })
})
