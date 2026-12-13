import { describe, expect, it } from "vitest"

import { formularioDemoUrl } from "@/lib/formulario-web-urls"

describe("formularioDemoUrl", () => {
  it("apunta a la demo del mismo origen, sin parámetros", () => {
    expect(formularioDemoUrl("https://app.ejemplo.com")).toBe("https://app.ejemplo.com/formulario-demo")
  })
})
